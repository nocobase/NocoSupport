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

import { mentionedUsers, slackWords } from './content.js';
import {
  SLACK_UNREACHABLE,
  SlackApiError,
  SlackGateway,
  type SlackChannelEvent,
  type SlackMessageEvent,
} from './gateway.js';
import type {
  SlackBusiness,
  SlackFileRef,
  SlackGatewayInput,
} from './tokens.js';

// One Slack connection as a messaging channel. A message is told apart by its channel and timestamp
// (`channel:ts`); a business record's thread is the Slack thread hanging off its first message, so a thread's id is
// that message's id.

export const SLACK_PLATFORM: string = 'slack';
/** What a received file may weigh when the business sets no policy of its own (`SlackBusiness.inboundFiles`). */
export const SLACK_DEFAULT_FILE_BYTES: number = 100 * 1024 * 1024;
const NAMES_FOR_MS = 10 * 60_000;
/** Message kinds that are someone saying something; the others are joins, edits, deletions and the like. */
const SPOKEN_SUBTYPES: readonly (string | undefined)[] = [
  undefined,
  'file_share',
  'thread_broadcast',
];
/**
 * What trying again cannot change: the channel is gone or archived, or the message is too long. A bot not in the channel
 * or a missing scope is retried, since an administrator can fix either while the reply waits.
 */
const PERMANENT_CODES: readonly string[] = [
  'channel_not_found',
  'is_archived',
  'msg_too_long',
];
/** A connection without tokens: nothing to open. */
const NO_TOKEN = 'NO_TOKEN';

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

export interface SlackChannelOptions {
  /** Opens the Socket Mode connection on start; off on a process that should not receive Slack's events. */
  readonly socketMode: boolean;
}

export interface SlackChannelDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly logger: MessagingLogger;
  readonly options: SlackChannelOptions;
  readonly business: () => SlackBusiness;
  readonly gatewayFor: (input: SlackGatewayInput) => SlackGateway;
  /** What is said in place of files a message's words cannot carry, in a locale. */
  readonly attachmentNote: (locale: string) => Promise<string>;
}

/** What a message's `content` keeps: its text, and its files (`fileCount` alone in what was kept before files came). */
interface SlackContent {
  readonly text: string;
  readonly fileCount: number;
  readonly files?: readonly SlackFileRef[];
}

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const messageKey = (channel: string, ts: string) => `${channel}:${ts}`;

export class SlackChannel extends MessagingChannel {
  readonly platform: string = SLACK_PLATFORM;
  private gateway: { key: string; value: SlackGateway } | null = null;
  private closeConnection: (() => void) | null = null;
  private readonly names = new Map<
    string,
    { at: number; name: string | null }
  >();
  private readonly downloaded = new WeakMap<
    MessagingRow,
    { files: readonly File[]; refused: readonly MessagingRefusedFile[] }
  >();

  constructor(
    readonly connectionId: string,
    private readonly deps: SlackChannelDeps,
  ) {
    super(deps.database, deps.logger);
  }

  protected defaultLocale(): string {
    return this.deps.business().chatLocale?.(this.connectionId) ?? 'en-US';
  }

  /**
   * The connection as the engine reads it: whether it is enabled, and the bot and workspace as its last test found
   * them. Undefined when there is no such Slack connection.
   */
  async app(): Promise<MessagingRow | undefined> {
    const record = await this.deps.connections().get(this.connectionId);
    if (record?.platform !== SLACK_PLATFORM) return undefined;
    const identity = record.identity ?? {};
    return {
      id: record.id,
      enabled: record.enabled,
      name: record.name,
      botUserId: str(identity.userId) || null,
      botName: str(identity.name) || record.name,
      teamId: str(identity.teamId) || null,
      teamName: str(identity.teamName) || null,
      updatedAt: record.updatedAt,
    };
  }

  /** The gateway of the connection as saved now, made again when its settings or tokens change. */
  async gatewayOf(app: MessagingRow): Promise<SlackGateway> {
    const updatedAt =
      app.updatedAt instanceof Date ? app.updatedAt.getTime() : 0;
    const key = `${str(app.id)}:${updatedAt}`;
    if (this.gateway?.key === key) return this.gateway.value;
    const connection = await this.deps.connections().open(this.connectionId);
    const botToken = connection?.secrets.botToken;
    const appToken = connection?.secrets.appToken;
    if (!botToken || !appToken)
      throw new SlackApiError(NO_TOKEN, 'The connection has no tokens.');
    const value = this.deps.gatewayFor({
      connectionId: this.connectionId,
      botToken,
      appToken,
      name: str(app.botName) || null,
      teamName: str(app.teamName) || null,
    });
    this.gateway = { key, value };
    return value;
  }

  /** Opens the Socket Mode connection the saved connection asks for, closing any other. */
  async connect(): Promise<void> {
    this.disconnect();
    if (!this.deps.options.socketMode) return;
    const app = await this.app();
    if (!app?.enabled) return;
    let gateway: SlackGateway;
    try {
      gateway = await this.gatewayOf(app);
    } catch (error) {
      if (!(error instanceof SlackApiError && error.code === NO_TOKEN))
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
          { connectionId: this.connectionId, error: error.message },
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
   * a message that mentions the bot or is written in a bound thread is stored; anything else said in the channel is
   * dropped here, unread.
   */
  async receive(event: SlackMessageEvent): Promise<void> {
    // The bot joining a channel, which Slack says with a message of its own: the channel is registered now, so it can be
    // bound before anyone mentions the bot there.
    if (event.subtype === 'channel_join' && event.channel && event.user) {
      if (event.channel_type === 'im' || event.channel_type === 'mpim') return;
      const app = await this.app();
      if (!app?.enabled) return;
      const joined = event.user_team ?? event.team;
      if (event.user === str(app.botUserId)) await this.addChat(event.channel);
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
      ? messageKey(event.channel, event.thread_ts)
      : null;
    const inThread = root !== null && (await this.isBoundThread(root));
    if (!mentionsBot && !inThread) return;
    const team = event.user_team ?? event.team;
    // Someone from another workspace: the channel is shared now, though it was not when it first appeared.
    if (team && team !== str(app.teamId))
      await this.markExternal(event.channel);
    const id = messageKey(event.channel, event.ts);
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
        files: (event.files ?? []).map((file): SlackFileRef => ({
          id: file.id ?? '',
          name: file.name ?? null,
          mimeType: file.mimetype ?? null,
          url: file.url_private_download ?? file.url_private ?? null,
          ...(typeof file.size === 'number' ? { size: file.size } : {}),
        })),
      } satisfies SlackContent),
      mentions: null,
    });
  }

  /**
   * A channel the bot is in changed: renamed, its new name is taken; left by the bot, archived or deleted, it is
   * removed, so it leaves the list and replies stop going into it. The bot added again, it comes back unbound.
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
      if (name) await this.renameChat(chatId, name);
      return;
    }
    await this.removeChat(chatId);
  }

  /**
   * Sends a reply into its thread: its words first, in Markdown; then its files, uploaded as one message
   * (`files:write`). Files Slack refuses (the app lacks the scope, say) are not tried again: the business is asked what
   * to say about them. Not reaching Slack throws, so the whole reply is tried again; Slack has no idempotency key, so its
   * words can then appear twice.
   */
  protected async send(
    app: MessagingRow,
    target: MessagingSendTarget,
  ): Promise<string> {
    // A reply hangs off the timestamp of the thread's first message.
    const threadTs = target.messageId.slice(target.chatId.length + 1);
    const gateway = await this.gatewayOf(app);
    const business = this.deps.business();
    const { files, missing } = (await business.outboundFiles?.(
      target.payload,
    )) ?? { files: [], missing: 0 };
    let refused = missing;
    const words = (
      business.outboundText ? business.outboundText(target.text) : target.text
    ).trim();
    const sent: string[] = [];
    if (words)
      sent.push(
        await gateway.post({ channel: target.chatId, threadTs, text: words }),
      );
    if (files.length) {
      try {
        await gateway.upload({
          channel: target.chatId,
          threadTs,
          files: files.map((file) => ({
            name: file.filename,
            bytes: file.bytes,
          })),
        });
      } catch (error) {
        if (
          !(error instanceof SlackApiError) ||
          error.code === SLACK_UNREACHABLE
        )
          throw error;
        refused += files.length;
        this.logger.warn(
          { code: error.code, error: error.message },
          'Slack refused a reply’s files.',
        );
      }
    }
    if (refused) {
      const note = await business.filesNotSent?.({
        connectionId: this.connectionId,
        text: target.text,
        count: refused,
      });
      if (note)
        sent.push(
          await gateway.post({ channel: target.chatId, threadTs, text: note }),
        );
    }
    return sent[0] ?? '';
  }

  protected async chatDetails(
    app: MessagingRow,
    chatId: string,
  ): Promise<MessagingChatDetails> {
    return (await this.gatewayOf(app)).channel(chatId);
  }

  private async nameFor(
    app: MessagingRow,
    user: string,
  ): Promise<string | null> {
    const cached = this.names.get(user);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS) return cached.name;
    let name: string | null = null;
    try {
      name = await (await this.gatewayOf(app)).userName(user);
    } catch {
      // Unsigned is better than not at all; it is asked again after the wait.
    }
    this.names.set(user, { at: Date.now(), name });
    return name;
  }

  protected senderName(
    app: MessagingRow,
    _chatId: string,
    senderId: string,
  ): Promise<string | null> {
    return this.nameFor(app, senderId);
  }

  protected async read(
    app: MessagingRow,
    message: MessagingRow,
    locale: string,
  ): Promise<string> {
    const {
      text,
      fileCount,
      files = [],
    } = JSON.parse(str(message.content)) as SlackContent;
    let missed = fileCount;
    if (files.length) {
      const result = await this.download(app, message, files);
      this.downloaded.set(message, result);
      missed = result.refused.length;
    } else this.downloaded.set(message, { files: [], refused: [] });
    const botUserId = str(app.botUserId) || null;
    const names = new Map<string, string>();
    for (const user of mentionedUsers(text)) {
      if (user === botUserId) continue;
      const name = await this.nameFor(app, user);
      if (name) names.set(user, name);
    }
    return slackWords({
      text,
      fileCount: missed,
      botUserId,
      names,
      attachmentNote: missed ? await this.deps.attachmentNote(locale) : '',
    });
  }

  /** Downloads a message's files under the business's policy, or each up to the default size without one. */
  private async download(
    app: MessagingRow,
    message: MessagingRow,
    refs: readonly SlackFileRef[],
  ): Promise<{
    files: readonly File[];
    refused: readonly MessagingRefusedFile[];
  }> {
    const gateway = await this.gatewayOf(app);
    const named = refs.map((ref, index) => ({
      ...ref,
      // One Slack names nowhere is named by the message and its place in it.
      fallbackName: `file-${str(message.messageId).slice(-8)}-${index + 1}`,
    }));
    const fallbacks = new Map<SlackFileRef, string>(
      named.map((ref) => [ref, ref.fallbackName]),
    );
    const fetchOne = async (ref: SlackFileRef, maxBytes: number) => {
      try {
        const downloaded = await gateway.download({
          id: ref.id,
          url: ref.url,
          mimeType: ref.mimeType,
          maxBytes,
        });
        const { bytes, mimeType } = downloaded;
        const fallback = fallbacks.get(ref) ?? `file-${ref.id}`;
        const name =
          ref.name ??
          downloaded.name ??
          (MIME_EXTENSIONS[mimeType]
            ? `${fallback}.${MIME_EXTENSIONS[mimeType]}`
            : fallback);
        return new File([new Uint8Array(bytes)], name, {
          type:
            mimeType === 'application/octet-stream'
              ? (ref.mimeType ?? mimeType)
              : mimeType,
        });
      } catch (error) {
        this.logger.warn(
          {
            code: error instanceof SlackApiError ? error.code : undefined,
            error: error instanceof Error ? error.message : String(error),
          },
          'A Slack message’s file could not be downloaded.',
        );
        // The policies tell a file too large from one that could not be fetched by this message.
        throw new Error(
          error instanceof SlackApiError && error.code === 'FILE_TOO_LARGE'
            ? 'FILE_TOO_LARGE'
            : 'FILE_NOT_FETCHED',
          { cause: error },
        );
      }
    };
    const business = this.deps.business();
    if (business.inboundFiles) return business.inboundFiles(named, fetchOne);
    const files: File[] = [];
    const refused: MessagingRefusedFile[] = [];
    for (const ref of named) {
      try {
        files.push(await fetchOne(ref, SLACK_DEFAULT_FILE_BYTES));
      } catch (error) {
        refused.push({
          name: ref.name ?? ref.fallbackName,
          reason:
            error instanceof Error && error.message === 'FILE_TOO_LARGE'
              ? 'FILE_TOO_LARGE'
              : 'FILE_NOT_FETCHED',
        });
      }
    }
    return { files, refused };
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
      error instanceof SlackApiError && PERMANENT_CODES.includes(error.code)
    );
  }

  protected errorCode(error: unknown): string {
    return error instanceof SlackApiError ? error.code : 'SEND_FAILED';
  }
}
