import type { ServerFileRepositoryManager } from '@nocobase/app-plugin-file/server';
import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import {
  FILES_COLLECTION,
  fileContents,
  servedMimeType,
} from '../../support/files.js';
import { imReply, scriptLanguage } from '../../support/im-auto-replies.js';
import { readSetting } from '../../support/settings.js';
import {
  type RefusedImFile,
  type StoredImFiles,
  storeImFiles,
} from '../support-im/files.js';

import {
  ImChannelService,
  str,
  type ImLogger,
  type Row,
} from '../support-im/service.js';
import { mentionedUsers, slackWords } from './content.js';
import {
  DEMO_SLACK_APP_TOKEN,
  DEMO_SLACK_BOT_TOKEN,
  DEMO_SLACK_BOT_ID,
  DEMO_SLACK_TEAM_ID,
  DemoSlackGateway,
} from './demo-gateway.js';
import {
  SLACK_UNREACHABLE,
  SlackApiError,
  SlackGateway,
  type SlackChannelEvent,
  type SlackMessageEvent,
} from './gateway.js';

// Slack as a group channel: its connection, what its events look like, and what it can say about a channel and a person.

export const SLACK_SECRET_PURPOSE = 'support.slack';
export const SLACK_APP_ID = 'default';
const NAMES_FOR_MS = 10 * 60_000;
/** Message kinds that are someone saying something; the others are joins, edits, deletions and the like. */
const SPOKEN_SUBTYPES: readonly (string | undefined)[] = [
  undefined,
  'file_share',
  'thread_broadcast',
];

export interface SlackOptions {
  /** Where the API is, in place of Slack's own: for tests. */
  readonly apiUrl?: string;
  /** Opens the Socket Mode connection on start; off in tests that hand events to `receive`. */
  readonly socketMode: boolean;
}

const messageId = (channel: string, ts: string) => `${channel}:${ts}`;

/** A file a message brought, as it is kept with the message until the message is handled. */
interface StoredFileRef {
  readonly id: string;
  readonly name: string | null;
  readonly mimeType: string | null;
  readonly url: string | null;
}

/** What a message's `content` keeps: its text, and its files (`fileCount` alone in what was kept before files came). */
interface SlackContent {
  readonly text: string;
  readonly fileCount: number;
  readonly files?: readonly StoredFileRef[];
}

/** The extension a file named by its id alone is given, by its type, so it opens and previews as what it is. */
const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/zip': 'zip',
};

/** An image written into a reply's words, which Slack shows as a file of the reply's rather than in its text. */
const INLINE_IMAGE = /!\[[^\]]*\]\(attachment:\/\/[^)\s]+\)/gu;

export class SupportSlackService extends ImChannelService {
  readonly provider = 'slack';
  private gateway: { key: string; value: SlackGateway } | null = null;
  private closeConnection: (() => void) | null = null;
  private readonly names = new Map<
    string,
    { at: number; name: string | null }
  >();
  /** The files a message's words were written with, downloaded then, until the message's change stores them. */
  private readonly downloaded = new WeakMap<Row, readonly File[]>();
  /** The files a message brought that were not downloaded, and why, until the message's change records them. */
  private readonly notDownloaded = new WeakMap<Row, readonly RefusedImFile[]>();

  constructor(
    database: DatabaseManager,
    private readonly secrets: SecretsService,
    runtime: () => LifecycleRuntime,
    private readonly files: ServerFileRepositoryManager,
    private readonly options: SlackOptions,
    logger: ImLogger,
  ) {
    super(database, runtime, logger);
  }

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  private sealOptions() {
    return { purpose: SLACK_SECRET_PURPOSE, aad: [SLACK_APP_ID] };
  }

  seal(token: string): string {
    return this.secrets.seal(token, this.sealOptions());
  }

  open(sealed: string): string {
    return this.secrets.open(sealed, this.sealOptions());
  }

  gatewayFor(
    tokens: { botToken: string; appToken: string },
    botName = 'NocoBase Support',
    teamName = 'NocoBase Demo',
  ): SlackGateway {
    if (tokens.botToken === DEMO_SLACK_BOT_TOKEN)
      return new DemoSlackGateway(botName, teamName);
    return new SlackGateway(tokens, this.options.apiUrl);
  }

  isDemoApp(app: Row): boolean {
    try {
      return this.open(str(app.botToken)) === DEMO_SLACK_BOT_TOKEN;
    } catch {
      return false;
    }
  }

  /** Created only when there is no connection; a real connection is never overwritten. */
  async createDemoConnection(
    connection: DatabaseConnection,
    input: {
      readonly serviceUserId: string;
      readonly botName: string;
      readonly teamName: string;
    },
  ): Promise<string | null> {
    if (!this.canSeal) return null;
    const existing = await connection.query
      .selectFrom('supportSlackApps')
      .select('id')
      .where('id', '=', SLACK_APP_ID)
      .executeTakeFirst();
    if (existing) return null;
    const now = new Date();
    await connection.query
      .insertInto('supportSlackApps')
      .values({
        id: SLACK_APP_ID,
        botToken: this.seal(DEMO_SLACK_BOT_TOKEN),
        appToken: this.seal(DEMO_SLACK_APP_TOKEN),
        botUserId: DEMO_SLACK_BOT_ID,
        botName: input.botName,
        teamId: DEMO_SLACK_TEAM_ID,
        teamName: input.teamName,
        serviceUserId: input.serviceUserId,
        enabled: true,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    return SLACK_APP_ID;
  }

  async app(): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom('supportSlackApps')
      .selectAll()
      .where('id', '=', SLACK_APP_ID)
      .executeTakeFirst();
  }

  private gatewayOf(app: Row): SlackGateway {
    const key = `${str(app.botToken)}|${str(app.appToken)}`;
    if (this.gateway?.key !== key)
      this.gateway = {
        key,
        value: this.gatewayFor(
          {
            botToken: this.open(str(app.botToken)),
            appToken: this.open(str(app.appToken)),
          },
          str(app.botName),
          str(app.teamName),
        ),
      };
    return this.gateway.value;
  }

  /** Opens the connection the saved settings ask for, closing any other. */
  async connect(): Promise<void> {
    this.disconnect();
    const app = await this.app();
    if (!app?.enabled || !this.options.socketMode) return;
    let gateway: SlackGateway;
    try {
      gateway = this.gatewayOf(app);
    } catch {
      this.connection = { state: 'error', error: 'SECRET_UNAVAILABLE' };
      return;
    }
    this.connection = { state: 'connecting', error: null };
    this.closeConnection = gateway.connect({
      onEvent: (event) => this.receive(event),
      onChannelEvent: (event) => this.channelChanged(event),
      onReady: () => {
        this.connection = { state: 'connected', error: null };
      },
      onError: (error) => {
        this.connection = {
          state: 'error',
          error: error.message.slice(0, 200),
        };
        this.logger.warn(
          { error: error.message },
          'The Slack connection failed.',
        );
      },
    });
  }

  disconnect(): void {
    this.closeConnection?.();
    this.closeConnection = null;
    this.connection = { state: 'off', error: null };
  }

  /**
   * What the connection hands over. A mention can arrive twice, as a message and as a mention, and is stored once. Only
   * what concerns a ticket is written; anything else said in the channel is dropped here, unread and unstored.
   */
  async receive(event: SlackMessageEvent): Promise<void> {
    // The bot joining a channel, which Slack says with a message of its own: the channel is registered now, as Feishu's
    // bot-added event registers a group, so it can be bound before anyone mentions the bot there.
    if (event.subtype === 'channel_join' && event.channel && event.user) {
      if (event.channel_type === 'im' || event.channel_type === 'mpim') return;
      const app = await this.app();
      if (!app?.enabled) return;
      const joined = event.user_team ?? event.team;
      if (event.user === str(app.botUserId)) await this.addGroup(event.channel);
      // Someone from another workspace joining: the channel is shared now (Slack Connect).
      else if (joined && joined !== str(app.teamId))
        await this.markExternal(event.channel);
      return;
    }
    if (
      !event.channel ||
      !event.ts ||
      !event.user ||
      event.bot_id ||
      event.channel_type === 'im' ||
      event.channel_type === 'mpim' ||
      !SPOKEN_SUBTYPES.includes(event.subtype)
    )
      return;
    const app = await this.app();
    if (!app?.enabled) return;
    const text = event.text ?? '';
    const mentionsBot =
      event.type === 'app_mention' ||
      mentionedUsers(text).includes(str(app.botUserId));
    const root = event.thread_ts
      ? messageId(event.channel, event.thread_ts)
      : null;
    const inTicket = root !== null && (await this.isTicketThread(root));
    if (!mentionsBot && !inTicket) return;
    const team = event.user_team ?? event.team;
    // Someone from another workspace: the channel is shared now, though it was not when it first appeared.
    if (team && team !== str(app.teamId))
      await this.markExternal(event.channel);
    const id = messageId(event.channel, event.ts);
    await this.store({
      messageId: id,
      chatId: event.channel,
      rootMessageId: root ?? id,
      senderId: event.user,
      fromOwnTenant: Boolean(team) && team === str(app.teamId),
      mentionsBot,
      messageType: event.subtype ?? 'message',
      content: JSON.stringify({
        text,
        fileCount: event.files?.length ?? 0,
        files: (event.files ?? []).map((file): StoredFileRef => ({
          id: file.id ?? '',
          name: file.name ?? null,
          mimeType: file.mimetype ?? null,
          url: file.url_private_download ?? file.url_private ?? null,
        })),
      } satisfies SlackContent),
      mentions: null,
    });
  }

  /**
   * A channel the bot is in changed: renamed, its new name is taken; left by the bot, archived or deleted, it is removed
   * as by hand, so it leaves the list and its tickets stop replying into it, as a disbanded Feishu group is. The bot
   * added again, it comes back unbound.
   */
  async channelChanged(event: SlackChannelEvent): Promise<void> {
    const chatId =
      typeof event.channel === 'string' ? event.channel : event.channel?.id;
    if (!chatId) return;
    const app = await this.app();
    if (!app?.enabled) return;
    if (event.type === 'channel_rename' || event.type === 'group_rename') {
      const name =
        typeof event.channel === 'object' ? event.channel.name : undefined;
      if (name) await this.renameGroup(chatId, name);
      return;
    }
    await this.removeGroup(chatId);
  }

  /**
   * Sends a reply into its thread: its words first, in Markdown, without the images written into them; then its files,
   * those images included, uploaded as one message (`files:write`). Files Slack refuses (the app lacks the scope, say)
   * are not tried again: the thread is told how many did not come. Not reaching Slack throws, so the whole reply is tried
   * again; Slack has no idempotency key, so its words can then appear twice.
   */
  protected async send(
    app: Row,
    target: {
      chatId: string;
      messageId: string;
      text: string;
      payload?: unknown;
    },
  ): Promise<string> {
    // A message is told apart by channel and timestamp; a reply hangs off the timestamp of the thread's first message.
    const threadTs = target.messageId.slice(target.chatId.length + 1);
    const gateway = this.gatewayOf(app);
    const fileIds = (target.payload as { fileIds?: unknown } | null)?.fileIds;
    const ids = Array.isArray(fileIds) ? fileIds.map(str).filter(Boolean) : [];
    const rows: Row[] = ids.length
      ? await this.root()
          .query.selectFrom(FILES_COLLECTION)
          .selectAll()
          .where('id', 'in', ids)
          .execute()
      : [];
    const ordered = rows.sort(
      (a, b) => ids.indexOf(str(a.id)) - ids.indexOf(str(b.id)),
    );
    let refused = ids.length - ordered.length;
    const words = target.text.replace(INLINE_IMAGE, '').trim();
    const sent: string[] = [];
    if (words)
      sent.push(
        await gateway.post({ channel: target.chatId, threadTs, text: words }),
      );
    if (ordered.length) {
      const contents = await fileContents(ordered);
      try {
        await gateway.upload({
          channel: target.chatId,
          threadTs,
          files: contents.map((file) => ({
            name:
              str(ordered.find((row) => str(row.id) === file.id)?.filename) ||
              file.id,
            bytes: file.bytes,
          })),
        });
      } catch (error) {
        if (
          !(error instanceof SlackApiError) ||
          error.code === SLACK_UNREACHABLE
        )
          throw error;
        refused += ordered.length;
        this.logger.warn(
          { code: error.code, error: error.message },
          'Slack refused a reply’s files.',
        );
      }
    }
    if (refused) {
      // In the language the reply is plainly written in, which is the customer's.
      const note = await imReply(
        this.root(),
        this.provider,
        'filesNotSent',
        scriptLanguage(target.text),
        { count: refused },
      );
      sent.push(
        await gateway.post({ channel: target.chatId, threadTs, text: note }),
      );
    }
    return sent[0] ?? '';
  }

  protected groupDetails(app: Row, chatId: string) {
    return this.gatewayOf(app).channel(chatId);
  }

  private async nameFor(app: Row, user: string): Promise<string | null> {
    const cached = this.names.get(user);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS) return cached.name;
    let name: string | null = null;
    try {
      name = await this.gatewayOf(app).userName(user);
    } catch {
      // Unsigned is better than not at all; it is asked again after the wait.
    }
    this.names.set(user, { at: Date.now(), name });
    return name;
  }

  protected senderName(
    app: Row,
    _chatId: string,
    senderId: string,
  ): Promise<string | null> {
    return this.nameFor(app, senderId);
  }

  protected async wordsOf(
    app: Row,
    message: Row,
    locale: unknown,
  ): Promise<string> {
    const {
      text,
      fileCount,
      files = [],
    } = JSON.parse(str(message.content)) as SlackContent;
    const missed = files.length
      ? await this.download(app, message, files)
      : fileCount;
    const botUserId = str(app.botUserId) || null;
    const names = new Map<string, string>();
    for (const user of mentionedUsers(text)) {
      if (user === botUserId) continue;
      const name = await this.nameFor(app, user);
      if (name) names.set(user, name);
    }
    return slackWords({ text, fileCount: missed, botUserId, names, locale });
  }

  /**
   * Downloads a message's files for its ticket, held to the upload policy, until its change stores them; answers how
   * many did not come, which its words then say are left in the channel. A message kept before files were downloaded
   * has none to download, only its count.
   */
  private async download(
    app: Row,
    message: Row,
    refs: readonly StoredFileRef[],
  ): Promise<number> {
    const policy = (await readSetting(this.root(), 'uploads')).values;
    const kept: File[] = [];
    const refused: RefusedImFile[] = [];
    for (const [index, ref] of refs.entries()) {
      // One Slack names nowhere is named by the message and its place in it, its extension by its type.
      const unnamed = `file-${str(message.messageId).slice(-8)}-${index + 1}`;
      let name = ref.name ?? unnamed;
      if (kept.length >= policy.maxFiles) {
        refused.push({ name, reason: 'FILES_TOO_MANY' });
        continue;
      }
      try {
        const downloaded = await this.gatewayOf(app).download({
          id: ref.id,
          url: ref.url,
          mimeType: ref.mimeType,
        });
        const { bytes, mimeType } = downloaded;
        name =
          ref.name ??
          downloaded.name ??
          (MIME_EXTENSIONS[mimeType]
            ? `${unnamed}.${MIME_EXTENSIONS[mimeType]}`
            : unnamed);
        const ext = /\.([^.]+)$/u.exec(name)?.[1]?.toLowerCase() ?? '';
        if (bytes.length > policy.maxFileSizeMb * 1024 * 1024) {
          refused.push({ name, reason: 'FILE_TOO_LARGE' });
          continue;
        }
        if (policy.blockedExtensions.includes(ext)) {
          refused.push({ name, reason: 'FILE_TYPE_BLOCKED' });
          continue;
        }
        kept.push(
          new File([new Uint8Array(bytes)], name, {
            type:
              mimeType === 'application/octet-stream'
                ? (ref.mimeType ?? servedMimeType(ext))
                : mimeType,
          }),
        );
      } catch (error) {
        refused.push({ name, reason: 'FILE_NOT_FETCHED' });
        this.logger.warn(
          {
            code: error instanceof SlackApiError ? error.code : undefined,
            error: error instanceof Error ? error.message : String(error),
          },
          'A Slack message’s file could not be downloaded.',
        );
      }
    }
    this.downloaded.set(message, kept);
    this.notDownloaded.set(message, refused);
    return refused.length;
  }

  protected override fetchFiles(
    _app: Row,
    message: Row,
  ): Promise<readonly File[]> {
    return Promise.resolve(this.downloaded.get(message) ?? []);
  }

  protected override refusedOf(message: Row): readonly RefusedImFile[] {
    return this.notDownloaded.get(message) ?? [];
  }

  protected override storeFiles(
    connection: DatabaseConnection,
    app: Row,
    files: readonly File[],
    owner: { readonly type: 'ticket' | 'ticketEntry'; readonly id: string },
  ): Promise<StoredImFiles> {
    return storeImFiles(this.files, connection, app, files, owner);
  }

  protected errorCode(error: unknown): string {
    return error instanceof SlackApiError ? error.code : 'SEND_FAILED';
  }
}
