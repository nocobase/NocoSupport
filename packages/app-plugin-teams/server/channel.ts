import type { ConnectionsService } from '@nocobase/app-plugin-connections/server';
import {
  MessagingChannel,
  type MessagingChatDetails,
  type MessagingLogger,
  type MessagingRefusedFile,
  type MessagingRow,
  type MessagingSendTarget,
} from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';
import { randomUUID } from 'node:crypto';

import { teamsWords, withoutMentions } from './content.js';
import { replyProgress, type TeamsFileRef } from './files.js';
import {
  TeamsApiError,
  type TeamsCredentials,
  type TeamsEndpoints,
  type TeamsGateway,
  type TeamsMember,
} from './gateway.js';
import type { FileConsent, TeamsGraph } from './graph.js';
import { inlineImage } from './inline-image.js';
import type { TeamsBusiness } from './tokens.js';

// One Teams connection as a messaging channel, in channels only: a group chat has no threads to keep one record's
// messages apart. In a channel a thread's conversation id ends in `;messageid=` and its first message, which is what
// `rootMessageId` holds and where anything sent goes; a stored message's own id adds its activity id after a bar.
// Microsoft delivers activities to a public address; the connection's webhook proves them and hands them to `receive`.

export const TEAMS_PLATFORM: string = 'teams';
/** What a received file may weigh when the business sets no policy of its own (`TeamsBusiness.inboundFiles`). */
export const TEAMS_DEFAULT_FILE_BYTES: number = 25 * 1024 * 1024;
/** Where each channel is served from, by connection: Microsoft says to keep it, and it can change. */
export const TEAMS_CHANNELS_TABLE: string = 'teamsChannels';
const NAMES_FOR_MS = 10 * 60_000;
/** Microsoft asks for these to be retried; it says not to retry the rest. */
const RETRYABLE_STATUSES: readonly number[] = [0, 412, 429, 502, 503, 504];
const THREAD_MARK = ';messageid=';
/** A connection without a secret: nothing to sign in with. */
const NO_SECRET = 'NO_SECRET';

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

export interface TeamsChannelDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly logger: MessagingLogger;
  readonly endpoints: TeamsEndpoints;
  readonly business: () => TeamsBusiness;
  readonly gatewayFor: (
    credentials: TeamsCredentials & { readonly connectionId: string },
  ) => TeamsGateway;
  /** The Graph client, separate from the Bot Framework's and always through the bot's own tenant. */
  readonly graphFor: (
    credentials: TeamsCredentials & { readonly connectionId: string },
  ) => TeamsGraph;
  /** What is said in place of files a message's words cannot carry, in a locale. */
  readonly attachmentNote: (locale: string) => Promise<string>;
}

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const messageKey = (conversationId: string, id: string) =>
  `${conversationId}|${id}`;

export class TeamsChannel extends MessagingChannel {
  readonly platform: string = TEAMS_PLATFORM;
  private gateway: { key: string; value: TeamsGateway } | null = null;
  private graph: { key: string; value: TeamsGraph } | null = null;
  private readonly members = new Map<
    string,
    { at: number; member: TeamsMember | null }
  >();
  private readonly downloaded = new WeakMap<
    MessagingRow,
    {
      files: readonly File[];
      refused: readonly MessagingRefusedFile[];
    }
  >();

  constructor(
    readonly connectionId: string,
    private readonly deps: TeamsChannelDeps,
  ) {
    super(deps.database, deps.logger);
  }

  protected defaultLocale(): string {
    return this.deps.business().chatLocale?.(this.connectionId) ?? 'en-US';
  }

  /**
   * The connection as the engine reads it: whether it is enabled, the bot's app id, its tenant and whether it was made
   * multi-tenant. Undefined when there is no such Teams connection.
   */
  async app(): Promise<MessagingRow | undefined> {
    const record = await this.deps.connections().get(this.connectionId);
    if (record?.platform !== TEAMS_PLATFORM) return undefined;
    return {
      id: record.id,
      enabled: record.enabled,
      name: record.name,
      appId: str(record.settings.appId),
      tenantId: str(record.settings.tenantId),
      multiTenant: record.settings.multiTenant === true,
      updatedAt: record.updatedAt,
    };
  }

  private async credentials(app: MessagingRow): Promise<TeamsCredentials> {
    const connection = await this.deps.connections().open(this.connectionId);
    const appSecret = connection?.secrets.appSecret;
    if (!appSecret)
      throw new TeamsApiError(
        0,
        NO_SECRET,
        'The connection has no client secret.',
      );
    return {
      appId: str(app.appId),
      appSecret,
      tenantId: str(app.tenantId),
      multiTenant: Boolean(app.multiTenant),
    };
  }

  private keyOf(app: MessagingRow): string {
    const updatedAt =
      app.updatedAt instanceof Date ? app.updatedAt.getTime() : 0;
    return `${str(app.id)}:${updatedAt}`;
  }

  /** The Bot Framework client of the connection as saved now, made again when its settings or secret change. */
  async gatewayOf(app: MessagingRow): Promise<TeamsGateway> {
    const key = this.keyOf(app);
    if (this.gateway?.key === key) return this.gateway.value;
    const value = this.deps.gatewayFor({
      ...(await this.credentials(app)),
      connectionId: this.connectionId,
    });
    this.gateway = { key, value };
    return value;
  }

  /** The Graph client: separate from the Bot Framework's, and always through the bot's own tenant. */
  async graphOf(app: MessagingRow): Promise<TeamsGraph> {
    const key = this.keyOf(app);
    if (this.graph?.key === key) return this.graph.value;
    const value = this.deps.graphFor({
      ...(await this.credentials(app)),
      multiTenant: false,
      connectionId: this.connectionId,
    });
    this.graph = { key, value };
    return value;
  }

  async fileConsent(): Promise<FileConsent> {
    const app = await this.app();
    if (!app) return 'notGranted';
    try {
      return await (await this.graphOf(app)).consent();
    } catch {
      return 'unavailable';
    }
  }

  private async channelRow(chatId: string): Promise<MessagingRow | undefined> {
    return this.root()
      .query.selectFrom(TEAMS_CHANNELS_TABLE)
      .selectAll()
      .where('connectionId', '=', this.connectionId)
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
        .query.updateTable(TEAMS_CHANNELS_TABLE)
        .set({ serviceUrl, updatedAt: now })
        .where('connectionId', '=', this.connectionId)
        .where('chatId', '=', chatId)
        .execute();
    else
      await this.root()
        .query.insertInto(TEAMS_CHANNELS_TABLE)
        .values({
          id: randomUUID(),
          connectionId: this.connectionId,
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
    app: MessagingRow,
    serviceUrl: string,
    scopes: readonly string[],
    memberId: string,
  ): Promise<TeamsMember | null> {
    const cached = this.members.get(memberId);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS) return cached.member;
    let member: TeamsMember | null = null;
    try {
      member = await (
        await this.gatewayOf(app)
      ).member(serviceUrl, scopes, memberId);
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
        await this.addChat(selected);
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
        await this.removeChat(channelId);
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
      .query.selectFrom(TEAMS_CHANNELS_TABLE)
      .select('chatId')
      .where('connectionId', '=', this.connectionId)
      .where('teamId', '=', teamId)
      .execute();
    for (const channel of channels) {
      const chatId = str(channel.chatId);
      if (removeTeam) await this.removeChat(chatId);
      else if (event === 'teamRenamed' || chatId === channelId)
        await this.renameChat(
          chatId,
          (await this.chatDetails(app, chatId)).name,
        );
    }
  }

  /**
   * What Microsoft delivers, already proved by the webhook. Only what concerns a bound thread or mentions the bot is
   * stored; anything else said in a channel is dropped here, unread. A chat with no channel in it is a group chat or a
   * private one, which this does not serve.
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
    const inThread = await this.isBoundThread(root);
    if (!mentionsBot && !inThread) return;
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
    const attachments = activity.attachments ?? [];
    const kind = (contentType: string | undefined) =>
      contentType?.toLowerCase() ?? '';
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
        documents: attachments
          .filter(
            ({ contentType }) =>
              contentType &&
              !kind(contentType).startsWith('text/') &&
              !kind(contentType).startsWith('image/'),
          )
          .map((file) => ({
            url: file.contentUrl ?? '',
            name: file.name ?? 'file',
          })),
        files: attachments
          .filter(({ contentType }) => kind(contentType).startsWith('image/'))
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
            attachments.some(
              ({ contentType, content }) =>
                kind(contentType) === 'text/html' &&
                typeof content === 'string' &&
                /<attachment\b/i.test(content),
            )
            ? 1
            : 0,
          attachments.filter(
            ({ contentType }) =>
              !kind(contentType).startsWith('text/') &&
              !kind(contentType).startsWith('image/'),
          ).length,
        ),
      }),
      mentions: null,
    });
  }

  protected async send(
    app: MessagingRow,
    target: MessagingSendTarget,
  ): Promise<string> {
    const channel = await this.channelRow(target.chatId);
    if (!channel)
      throw new TeamsApiError(404, 'CHANNEL_UNKNOWN', target.chatId);
    const gateway = await this.gatewayOf(app);
    const business = this.deps.business();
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
    );
    if (!state.textDone && target.text.trim()) {
      state.lastId = await gateway.post({ ...destination, text: target.text });
      state.textDone = true;
      await save();
    }
    const { files } = (await business.outboundFiles?.({
      fileIds: remaining,
    })) ?? { files: [] };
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
          const graph = await this.graphOf(app);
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
      const notice = await business.filesNotSent?.({
        connectionId: this.connectionId,
        text: target.text,
        count: notSent,
      });
      if (notice)
        state.lastId = await gateway.post({ ...destination, text: notice });
      state.noteDone = true;
      await save();
    }
    return state.lastId;
  }

  /** Whether a channel is shared cannot be read from what Teams sends, so all are external and the sender's tenant decides. */
  protected async chatDetails(
    app: MessagingRow,
    chatId: string,
  ): Promise<MessagingChatDetails> {
    const channel = await this.channelRow(chatId);
    const name =
      channel?.teamId && channel.serviceUrl
        ? await (
            await this.gatewayOf(app)
          ).channelName(str(channel.serviceUrl), str(channel.teamId), chatId)
        : null;
    return { name, external: true };
  }

  protected async senderName(
    app: MessagingRow,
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

  protected async read(
    app: MessagingRow,
    message: MessagingRow,
    locale: string,
  ): Promise<string> {
    const content = JSON.parse(str(message.content)) as {
      text: string;
      fileCount: number;
      files?: TeamsFileRef[];
      documents?: TeamsFileRef[];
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
    let documents: TeamsFileRef[] = [];
    let unsupported = content.fileCount;
    let documentError: Error | undefined;
    const graph = await this.graphOf(app);
    let fileChannel: { teamId: string; channelId: string } | undefined;
    if (content.fileCount && content.graph?.teamId) {
      try {
        if (await graph.hasConsent()) {
          const teamId =
            content.graph.graphTeamId ??
            (await (
              await this.gatewayOf(app)
            ).graphTeamId(content.serviceUrl ?? '', content.graph.teamId));
          fileChannel = { teamId, channelId: content.graph.channelId };
          documents = await graph.references(
            fileChannel,
            content.graph.rootId,
            content.graph.activityId,
          );
        }
      } catch (error) {
        // An attachment outage must not keep the customer's words out of the record.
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
    const download = async (
      ref: TeamsFileRef,
      maxBytes: number,
    ): Promise<File> => {
      if (documents.includes(ref)) {
        if (documentError || !fileChannel)
          throw documentError ?? new Error('FILE_NOT_FETCHED');
        return graph.download(ref, fileChannel, maxBytes);
      }
      return new File(
        [
          new Uint8Array(
            await (
              await this.gatewayOf(app)
            ).image(content.serviceUrl ?? '', ref.url, maxBytes),
          ),
        ],
        ref.name,
        { type: ref.mimeType ?? 'image/png' },
      );
    };
    const all = [...refs, ...documents];
    const business = this.deps.business();
    this.downloaded.set(
      message,
      all.length
        ? business.inboundFiles
          ? await business.inboundFiles(all, download)
          : await downloadAll(all, download)
        : { files: [], refused: [] },
    );
    return teamsWords({
      text: content.text,
      fileCount: unsupported,
      attachmentNote: unsupported ? await this.deps.attachmentNote(locale) : '',
    });
  }

  protected override fetchFiles(
    _app: MessagingRow,
    message: MessagingRow,
  ): Promise<readonly File[]> {
    return Promise.resolve(this.downloaded.get(message)?.files ?? []);
  }

  protected override refusedOf(
    message: MessagingRow,
  ): readonly MessagingRefusedFile[] {
    return this.downloaded.get(message)?.refused ?? [];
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

/** Every file up to the default size, when the business sets no policy. */
async function downloadAll(
  refs: readonly TeamsFileRef[],
  download: (ref: TeamsFileRef, maxBytes: number) => Promise<File>,
): Promise<{ files: File[]; refused: MessagingRefusedFile[] }> {
  const files: File[] = [];
  const refused: MessagingRefusedFile[] = [];
  for (const ref of refs) {
    if ((ref.size ?? 0) > TEAMS_DEFAULT_FILE_BYTES) {
      refused.push({ name: ref.name, reason: 'FILE_TOO_LARGE' });
      continue;
    }
    try {
      files.push(await download(ref, TEAMS_DEFAULT_FILE_BYTES));
    } catch (error) {
      refused.push({
        name: ref.name,
        reason:
          error instanceof Error && error.message === 'FILE_TOO_LARGE'
            ? 'FILE_TOO_LARGE'
            : 'FILE_NOT_FETCHED',
      });
    }
  }
  return { files, refused };
}
