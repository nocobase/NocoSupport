import type { ServerFileRepositoryManager } from '@nocobase/app-plugin-file/server';
import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import {
  ImChannelService,
  str,
  type ImLogger,
  type Row,
} from '../support-im/service.js';
import {
  fetchChatFiles,
  replyFiles,
  storeImFiles,
  type RefusedImFile,
  type StoredImFiles,
  type ChatFileRef,
} from '../support-im/files.js';
import { teamsWords, withoutMentions } from './content.js';
import { TeamsGraph, type FileConsent } from './graph.js';
import { inlineImage } from './inline-image.js';
import { replyProgress } from '../support-im/reply-progress.js';
import { imReply, scriptLanguage } from '../../support/im-auto-replies.js';
import {
  TeamsApiError,
  TeamsGateway,
  TeamsInboundVerifier,
  type TeamsEndpoints,
  type TeamsMember,
} from './gateway.js';

// Teams as a group channel, in channels only: a group chat has no threads to keep one ticket's messages apart. In a channel
// a thread's conversation id ends in `;messageid=` and its first message, which is what `rootMessageId` holds and where
// anything sent goes; a stored message's own id adds its activity id after a bar.

export const TEAMS_SECRET_PURPOSE = 'support.teams';
export const TEAMS_APP_ID = 'default';
const NAMES_FOR_MS = 10 * 60_000;
const ACTIVITY_MARK_EVERY_MS = 60_000;
/** Microsoft asks for these to be retried; it says not to retry the rest. */
const RETRYABLE_STATUSES: readonly number[] = [0, 412, 429, 502, 503, 504];
const THREAD_MARK = ';messageid=';

export interface TeamsActivity {
  readonly type?: string;
  readonly action?: string;
  readonly membersRemoved?: readonly { readonly id?: string }[];
  readonly id?: string;
  readonly channelId?: string;
  readonly serviceUrl?: string;
  readonly text?: string;
  readonly from?: { readonly id?: string; readonly name?: string };
  readonly recipient?: { readonly id?: string };
  readonly conversation?: { readonly id?: string };
  readonly channelData?: {
    readonly eventType?: string;
    readonly team?: { readonly id?: string; readonly aadGroupId?: string };
    readonly channel?: { readonly id?: string };
  };
  readonly entities?: readonly {
    readonly type?: string;
    readonly text?: string;
    readonly mentioned?: { readonly id?: string };
  }[];
  readonly attachments?: readonly {
    readonly contentType?: string;
    readonly contentUrl?: string;
    readonly content?: unknown;
    readonly name?: string;
  }[];
}

const messageKey = (conversationId: string, id: string) =>
  `${conversationId}|${id}`;

export class SupportTeamsService extends ImChannelService {
  readonly provider = 'teams';
  private gateway: { key: string; value: TeamsGateway } | null = null;
  private graph: { key: string; value: TeamsGraph } | null = null;
  private readonly verifier: TeamsInboundVerifier;
  private readonly members = new Map<
    string,
    { at: number; member: TeamsMember | null }
  >();
  private lastMarkedAt = 0;
  private readonly downloaded = new WeakMap<
    Row,
    { files: File[]; refused: RefusedImFile[] }
  >();

  constructor(
    database: DatabaseManager,
    private readonly secrets: SecretsService,
    runtime: () => LifecycleRuntime,
    private readonly files: ServerFileRepositoryManager,
    private readonly endpoints: TeamsEndpoints,
    logger: ImLogger,
  ) {
    super(database, runtime, logger);
    this.verifier = new TeamsInboundVerifier(endpoints);
  }

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  private sealOptions() {
    return { purpose: TEAMS_SECRET_PURPOSE, aad: [TEAMS_APP_ID] };
  }

  seal(secret: string): string {
    return this.secrets.seal(secret, this.sealOptions());
  }

  open(sealed: string): string {
    return this.secrets.open(sealed, this.sealOptions());
  }

  gatewayFor(credentials: ConstructorParameters<typeof TeamsGateway>[0]) {
    return new TeamsGateway(credentials, this.endpoints);
  }

  async app(): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom('supportTeamsApps')
      .selectAll()
      .where('id', '=', TEAMS_APP_ID)
      .executeTakeFirst();
  }

  private gatewayOf(app: Row): TeamsGateway {
    const key = [
      str(app.appId),
      str(app.appSecret),
      str(app.tenantId),
      str(app.multiTenant),
    ].join('|');
    if (this.gateway?.key !== key)
      this.gateway = {
        key,
        value: this.gatewayFor({
          appId: str(app.appId),
          appSecret: this.open(str(app.appSecret)),
          tenantId: str(app.tenantId),
          multiTenant: Boolean(app.multiTenant),
        }),
      };
    return this.gateway.value;
  }

  private graphOf(app: Row): TeamsGraph {
    const key = [str(app.appId), str(app.appSecret), str(app.tenantId)].join(
      '|',
    );
    if (this.graph?.key !== key)
      this.graph = {
        key,
        value: new TeamsGraph(
          {
            appId: str(app.appId),
            appSecret: this.open(str(app.appSecret)),
            tenantId: str(app.tenantId),
            multiTenant: false,
          },
          this.endpoints,
        ),
      };
    return this.graph.value;
  }

  async fileConsent(app: Row | undefined): Promise<FileConsent> {
    return app ? this.graphOf(app).consent() : 'notGranted';
  }

  /**
   * An activity Microsoft delivered, kept only when its token proves it. The answer says whether it was: an activity for
   * this bot that does not concern a ticket is still answered as received.
   */
  async accept(
    authorization: string | undefined,
    body: Uint8Array,
  ): Promise<boolean> {
    const app = await this.app();
    if (!app) return false;
    let activity: TeamsActivity;
    try {
      activity = JSON.parse(
        Buffer.from(body).toString('utf8'),
      ) as TeamsActivity;
    } catch {
      return false;
    }
    const proved = await this.verifier.verify({
      authorization,
      appId: str(app.appId),
      serviceUrl: activity.serviceUrl ?? '',
    });
    if (!proved) return false;
    await this.markActivity();
    if (app.enabled) await this.receive(activity);
    return true;
  }

  /** So settings can say the address works. A busy channel needs no write per message for that. */
  private async markActivity(): Promise<void> {
    const now = Date.now();
    if (now - this.lastMarkedAt < ACTIVITY_MARK_EVERY_MS) return;
    this.lastMarkedAt = now;
    await this.root()
      .query.updateTable('supportTeamsApps')
      .set({ lastActivityAt: new Date(now) })
      .where('id', '=', TEAMS_APP_ID)
      .execute();
  }

  private async channelRow(chatId: string): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom('supportTeamsChannels')
      .selectAll()
      .where('chatId', '=', chatId)
      .executeTakeFirst();
  }

  /** Where a channel is served from, which Microsoft says to keep and which can change. */
  private async rememberChannel(
    chatId: string,
    serviceUrl: string,
    teamId: string | undefined,
  ): Promise<void> {
    const now = new Date();
    const known = await this.channelRow(chatId);
    if (known && str(known.serviceUrl) === serviceUrl) return;
    if (known)
      await this.root()
        .query.updateTable('supportTeamsChannels')
        .set({ serviceUrl, updatedAt: now })
        .where('chatId', '=', chatId)
        .execute();
    else
      await this.root()
        .query.insertInto('supportTeamsChannels')
        .values({
          chatId,
          serviceUrl,
          teamId: teamId ?? null,
          createdAt: now,
          updatedAt: now,
        })
        .execute()
        // Two messages of a new channel at once: the other one wrote the same thing.
        .catch(async (error: unknown) => {
          if (!(await this.channelRow(chatId))) throw error;
        });
  }

  private async memberOf(
    app: Row,
    serviceUrl: string,
    scopes: readonly string[],
    memberId: string,
  ): Promise<TeamsMember | null> {
    const cached = this.members.get(memberId);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS) return cached.member;
    let member: TeamsMember | null = null;
    try {
      member = await this.gatewayOf(app).member(serviceUrl, scopes, memberId);
    } catch (error) {
      this.logger.warn(
        { error: String(error) },
        'Could not read a Teams member.',
      );
    }
    this.members.set(memberId, { at: Date.now(), member });
    return member;
  }

  private async lifecycle(activity: TeamsActivity): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    const teamId = activity.channelData?.team?.id;
    const channelId = activity.channelData?.channel?.id;
    const event = activity.channelData?.eventType;
    if (activity.type === 'installationUpdate' && activity.action === 'add') {
      const selected = activity.conversation?.id;
      if (teamId && selected && activity.serviceUrl) {
        await this.rememberChannel(selected, activity.serviceUrl, teamId);
        await this.addGroup(selected);
      }
      return;
    }
    if (
      activity.type === 'conversationUpdate' &&
      event === 'channelDeleted' &&
      channelId
    ) {
      // The channel id, not the event's conversation id (often General), identifies the removed channel.
      const known = await this.channelRow(channelId);
      if (known && (!teamId || known.teamId === teamId))
        await this.removeGroup(channelId);
      return;
    }
    const botRemoved =
      activity.type === 'installationUpdate'
        ? activity.action === 'remove'
        : Boolean(
            activity.recipient?.id &&
            activity.membersRemoved?.some(
              ({ id }) => id === activity.recipient?.id,
            ),
          );
    const removeTeam =
      botRemoved || event === 'teamDeleted' || event === 'teamArchived';
    const rename = event === 'channelRenamed' || event === 'teamRenamed';
    if (!teamId || (!removeTeam && !rename)) return;
    const channels = await this.root()
      .query.selectFrom('supportTeamsChannels')
      .select('chatId')
      .where('teamId', '=', teamId)
      .execute();
    for (const channel of channels) {
      const chatId = str(channel.chatId);
      if (removeTeam) await this.removeGroup(chatId);
      else if (event === 'teamRenamed' || chatId === channelId)
        await this.renameGroup(
          chatId,
          (await this.groupDetails(app, chatId)).name,
        );
    }
  }

  /**
   * What Microsoft delivers. Only what concerns a ticket is written; anything else said in a channel is dropped here,
   * unread and unstored. A chat with no channel in it is a group chat or a private one, which this does not serve.
   */
  async receive(activity: TeamsActivity): Promise<void> {
    if (activity.channelId !== 'msteams') return;
    if (
      activity.type === 'conversationUpdate' ||
      activity.type === 'installationUpdate'
    ) {
      await this.lifecycle(activity);
      return;
    }
    const { id, serviceUrl, from, recipient } = activity;
    const conversationId = activity.conversation?.id;
    if (
      activity.type !== 'message' ||
      activity.channelId !== 'msteams' ||
      !activity.channelData?.channel?.id ||
      !id ||
      !serviceUrl ||
      !from?.id ||
      !conversationId ||
      from.id === recipient?.id
    )
      return;
    const app = await this.app();
    if (!app?.enabled) return;
    const mentions = (activity.entities ?? []).filter(
      (entity) =>
        entity.type === 'mention' && entity.mentioned?.id === recipient?.id,
    );
    const mentionsBot = mentions.length > 0;
    const chatId = conversationId.split(THREAD_MARK)[0];
    const root = conversationId.includes(THREAD_MARK)
      ? conversationId
      : `${conversationId}${THREAD_MARK}${id}`;
    const inTicket = await this.isTicketThread(root);
    if (!mentionsBot && !inTicket) return;
    const teamId = activity.channelData.team?.id;
    await this.rememberChannel(chatId, serviceUrl, teamId);
    const member = await this.memberOf(
      app,
      serviceUrl,
      teamId ? [teamId, chatId] : [chatId],
      from.id,
    );
    if (!member?.name && from.name)
      this.members.set(from.id, {
        at: Date.now(),
        member: {
          name: from.name,
          tenantId: member?.tenantId ?? null,
          guest: member?.guest ?? false,
        },
      });
    await this.store({
      messageId: messageKey(root, id),
      chatId,
      rootMessageId: root,
      senderId: from.id,
      // A guest of our tenant is still someone else's: Teams says so as their role.
      fromOwnTenant:
        Boolean(member?.tenantId) &&
        member?.tenantId === str(app.tenantId) &&
        !member.guest,
      mentionsBot,
      messageType: 'message',
      content: JSON.stringify({
        text: withoutMentions(
          activity.text ?? '',
          mentions.map((mention) => mention.text ?? '').filter(Boolean),
        ),
        serviceUrl,
        graph: {
          teamId,
          graphTeamId: activity.channelData.team?.aadGroupId,
          channelId: chatId,
          rootId: root.split(THREAD_MARK)[1],
          activityId: id,
        },
        documents: (activity.attachments ?? [])
          .filter(
            ({ contentType }) =>
              contentType &&
              !contentType.toLowerCase().startsWith('text/') &&
              !contentType.toLowerCase().startsWith('image/'),
          )
          .map((file) => ({
            url: file.contentUrl ?? '',
            name: file.name ?? 'file',
          })),
        files: (activity.attachments ?? [])
          .filter(({ contentType }) =>
            contentType?.toLowerCase().startsWith('image/'),
          )
          .map((file, index) => ({
            url: file.contentUrl ?? '',
            name:
              file.name ??
              `image-${id}-${index + 1}.${file.contentType?.split('/')[1] === 'jpeg' ? 'jpg' : (file.contentType?.split('/')[1] ?? 'png')}`,
            mimeType: file.contentType,
          })),
        // A message's own words can come along as an HTML attachment.
        fileCount: Math.max(
          /<attachment\b/i.test(activity.text ?? '') ||
            (activity.attachments ?? []).some(
              ({ contentType, content }) =>
                contentType?.toLowerCase() === 'text/html' &&
                typeof content === 'string' &&
                /<attachment\b/i.test(content),
            )
            ? 1
            : 0,
          (activity.attachments ?? []).filter(
            ({ contentType }) =>
              !contentType?.toLowerCase().startsWith('text/') &&
              !contentType?.toLowerCase().startsWith('image/'),
          ).length,
        ),
      }),
      mentions: null,
    });
  }

  protected async send(
    app: Row,
    target: {
      chatId: string;
      messageId: string;
      text: string;
      uuid: string;
      payload: unknown;
    },
  ): Promise<string> {
    const channel = await this.channelRow(target.chatId);
    if (!channel)
      throw new TeamsApiError(404, 'CHANNEL_UNKNOWN', target.chatId);
    const gateway = this.gatewayOf(app);
    const destination = {
      serviceUrl: str(channel.serviceUrl),
      // A notice answers one message, in that message's thread.
      conversationId: target.messageId.split('|')[0],
    };
    const given = (target.payload as { fileIds?: unknown } | null)?.fileIds;
    if (!Array.isArray(given) || !given.length)
      return gateway.post({ ...destination, text: target.text });
    const { state, remaining, save } = replyProgress(
      this.root(),
      target.uuid,
      target.payload,
      'teamsProgress',
    );
    if (!state.textDone && target.text.trim()) {
      state.lastId = await gateway.post({ ...destination, text: target.text });
      state.textDone = true;
      await save();
    }
    const { files } = await replyFiles(this.root(), { fileIds: remaining });
    for (const id of remaining) {
      const file = files.find((file) => file.id === id);
      if (!file) {
        state.refused.push(id);
        await save();
        continue;
      }
      try {
        if (inlineImage(file.bytes, file.mimeType)) {
          state.lastId = await gateway.post({
            ...destination,
            text: '',
            image: {
              name: file.filename,
              mimeType: file.mimeType,
              bytes: file.bytes,
            },
          });
        } else {
          const graph = this.graphOf(app);
          if (!(await graph.hasConsent()))
            throw new TeamsApiError(
              403,
              'SITES_SELECTED_REQUIRED',
              'Site consent is required.',
            );
          state.uploaded ??= {};
          let url = state.uploaded[id];
          if (!url) {
            const teamId = await gateway.graphTeamId(
              str(channel.serviceUrl),
              str(channel.teamId),
            );
            const extension = file.filename
              .split('.')
              .at(-1)
              ?.replace(/[^a-z0-9]/gi, '')
              .slice(0, 16);
            url = await graph.upload(
              { teamId, channelId: target.chatId },
              `NocoSupport-${target.uuid}-${id}${extension ? '.' + extension : ''}`,
              file.bytes,
            );
            state.uploaded[id] = url;
            await save();
          }
          // The link uses the channel's existing membership; never create an anonymous sharing permission.
          state.lastId = await gateway.post({
            ...destination,
            text: `[${file.filename.replace(/[[\]\r\n]/g, '')}](${url.replace(/\(/g, '%28').replace(/\)/g, '%29')})`,
          });
        }
        state.done.push(id);
      } catch (error) {
        if (!this.isPermanent(error)) throw error;
        state.refused.push(id);
      }
      await save();
    }
    // Those left out when the reply was queued are counted here too, so the customer is told once.
    const left = (target.payload as { filesLeft?: unknown }).filesLeft;
    const notSent =
      state.refused.length + (typeof left === 'number' && left > 0 ? left : 0);
    if (notSent && !state.noteDone) {
      state.lastId = await gateway.post({
        ...destination,
        text: await imReply(
          this.root(),
          this.provider,
          'filesNotSent',
          scriptLanguage(target.text),
          { count: notSent },
        ),
      });
      state.noteDone = true;
      await save();
    }
    return state.lastId;
  }

  /** Whether a channel is shared cannot be read from what Teams sends, so all are external and the sender's tenant decides. */
  protected async groupDetails(app: Row, chatId: string) {
    const channel = await this.channelRow(chatId);
    const name =
      channel?.teamId && channel.serviceUrl
        ? await this.gatewayOf(app).channelName(
            str(channel.serviceUrl),
            str(channel.teamId),
            chatId,
          )
        : null;
    return { name, external: true };
  }

  protected async senderName(
    app: Row,
    chatId: string,
    senderId: string,
  ): Promise<string | null> {
    const channel = await this.channelRow(chatId);
    if (!channel) return null;
    const member = await this.memberOf(
      app,
      str(channel.serviceUrl),
      channel.teamId ? [str(channel.teamId), chatId] : [chatId],
      senderId,
    );
    return member?.name ?? null;
  }

  protected async wordsOf(
    app: Row,
    message: Row,
    locale: unknown,
  ): Promise<string> {
    const content = JSON.parse(str(message.content)) as {
      text: string;
      fileCount: number;
      files?: ChatFileRef[];
      documents?: ChatFileRef[];
      serviceUrl?: string;
      graph?: {
        teamId?: string;
        graphTeamId?: string;
        channelId: string;
        rootId: string;
        activityId: string;
      };
    };
    const refs = content.files ?? [];
    let documents: ChatFileRef[] = [];
    let unsupported = content.fileCount;
    let documentError: Error | undefined;
    const graph = this.graphOf(app);
    let fileChannel: { teamId: string; channelId: string } | undefined;
    if (content.fileCount && content.graph?.teamId) {
      try {
        if (await graph.hasConsent()) {
          const teamId =
            content.graph.graphTeamId ??
            (await this.gatewayOf(app).graphTeamId(
              content.serviceUrl ?? '',
              content.graph.teamId,
            ));
          fileChannel = { teamId, channelId: content.graph.channelId };
          documents = await graph.references(
            fileChannel,
            content.graph.rootId,
            content.graph.activityId,
          );
        }
      } catch (error) {
        // An attachment outage must not keep the customer's words out of the ticket.
        documentError =
          error instanceof Error ? error : new Error('FILE_NOT_FETCHED');
        documents = content.documents?.length
          ? content.documents
          : Array.from({ length: content.fileCount }, () => ({
              url: '',
              name: 'file',
            }));
      }
      if (documents.length) unsupported = 0;
    }
    const downloaded = await fetchChatFiles(
      this.root(),
      [...refs, ...documents],
      async (ref, maxBytes) => {
        if (documents.includes(ref)) {
          if (documentError || !fileChannel)
            throw documentError ?? new Error('FILE_NOT_FETCHED');
          return graph.download(ref, fileChannel, maxBytes);
        }
        return new File(
          [
            new Uint8Array(
              await this.gatewayOf(app).image(
                content.serviceUrl ?? '',
                ref.url,
                maxBytes,
              ),
            ),
          ],
          ref.name,
          { type: ref.mimeType ?? 'image/png' },
        );
      },
    );
    this.downloaded.set(message, downloaded);
    return teamsWords({ text: content.text, fileCount: unsupported, locale });
  }

  protected override fetchFiles(
    _app: Row,
    message: Row,
  ): Promise<readonly File[]> {
    return Promise.resolve(this.downloaded.get(message)?.files ?? []);
  }
  protected override refusedOf(message: Row): readonly RefusedImFile[] {
    return this.downloaded.get(message)?.refused ?? [];
  }
  protected override storeFiles(
    connection: DatabaseConnection,
    app: Row,
    files: readonly File[],
    owner: { type: 'ticket' | 'ticketEntry'; id: string },
  ): Promise<StoredImFiles> {
    return storeImFiles(this.files, connection, app, files, owner);
  }

  protected override isPermanent(error: unknown): boolean {
    return (
      error instanceof TeamsApiError &&
      !RETRYABLE_STATUSES.includes(error.status) &&
      !(error.code.startsWith('GRAPH_') && error.status >= 500)
    );
  }

  protected errorCode(error: unknown): string {
    return error instanceof TeamsApiError ? error.code : 'SEND_FAILED';
  }
}
