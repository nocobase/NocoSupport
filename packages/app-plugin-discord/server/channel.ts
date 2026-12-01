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

import { discordWords } from './content.js';
import {
  DiscordApiError,
  DiscordGateway,
  UNKNOWN_CHANNEL,
  type DiscordLifecycleEvent,
  type DiscordMessageEvent,
  type DiscordUser,
} from './gateway.js';
import type {
  DiscordBusiness,
  DiscordFileRef,
  DiscordGatewayInput,
} from './tokens.js';

// One Discord connection as a messaging channel. A business record's thread is a Discord thread: one the bot opens on
// the message that mentioned it, sharing that message's id, or the thread that message was already in. So a thread's
// id is what `rootMessageId` holds, and a stored message's own id (`channel:message`) says which channel it was
// written in.

export const DISCORD_PLATFORM: string = 'discord';
/** What a received file may weigh when the business sets no policy of its own (`DiscordBusiness.inboundFiles`). */
export const DISCORD_DEFAULT_FILE_BYTES: number = 25 * 1024 * 1024;
/** Discord takes this many files in one message. */
const FILES_PER_MESSAGE = 10;
const NAMES_FOR_MS = 10 * 60_000;
/** Message kinds that are someone saying something: plain, and a reply. The others are joins, pins and the like. */
const SPOKEN_TYPES: readonly number[] = [0, 19];
/** What trying again cannot change: no such place, no permission, a thread closed by a moderator, a message refused. */
const PERMANENT_CODES: readonly string[] = [
  UNKNOWN_CHANNEL,
  '10008',
  '50001',
  '50013',
  '50035',
  '50083',
  '160002',
  '160005',
];
/** A connection without a bot token: nothing to open. */
const NO_TOKEN = 'NO_TOKEN';

export interface DiscordChannelOptions {
  /** Opens the Gateway connection on start; off on a process that should not receive Discord's events. */
  readonly gateway: boolean;
}

export interface DiscordChannelDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly logger: MessagingLogger;
  readonly options: DiscordChannelOptions;
  readonly business: () => DiscordBusiness;
  readonly gatewayFor: (input: DiscordGatewayInput) => DiscordGateway;
  /** What is said in place of files a message's words cannot carry, in a locale. */
  readonly attachmentNote: (locale: string) => Promise<string>;
}

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const messageKey = (channelId: string, id: string) => `${channelId}:${id}`;

/** A person's name as a message says it: their name in that server first. */
const displayName = (
  user: DiscordUser,
  nick: string | null | undefined,
): string | null => nick || user.global_name || user.username || null;

export class DiscordChannel extends MessagingChannel {
  readonly platform: string = DISCORD_PLATFORM;
  private gateway: { key: string; value: DiscordGateway } | null = null;
  private readonly channelGuilds = new Map<string, string>();
  private readonly downloaded = new WeakMap<
    MessagingRow,
    { files: readonly File[]; refused: readonly MessagingRefusedFile[] }
  >();
  private closeConnection: (() => void) | null = null;
  private readonly names = new Map<
    string,
    { at: number; name: string | null }
  >();

  constructor(
    readonly connectionId: string,
    private readonly deps: DiscordChannelDeps,
  ) {
    super(deps.database, deps.logger);
  }

  protected defaultLocale(): string {
    return this.deps.business().chatLocale?.(this.connectionId) ?? 'en-US';
  }

  /**
   * The connection as the engine reads it: whether it is enabled, the bot as its last test found it, and the staff
   * roles. Undefined when there is no such Discord connection.
   */
  async app(): Promise<MessagingRow | undefined> {
    const record = await this.deps.connections().get(this.connectionId);
    if (record?.platform !== DISCORD_PLATFORM) return undefined;
    const identity = record.identity ?? {};
    const roles = record.settings.staffRoleIds;
    return {
      id: record.id,
      enabled: record.enabled,
      name: record.name,
      botUserId: str(identity.userId) || null,
      botName: str(identity.name) || record.name,
      applicationId: str(identity.applicationId) || null,
      staffRoleIds: Array.isArray(roles) ? roles.map(str) : [],
      updatedAt: record.updatedAt,
    };
  }

  /** The gateway of the connection as saved now, made again when its settings or token change. */
  async gatewayOf(app: MessagingRow): Promise<DiscordGateway> {
    const updatedAt =
      app.updatedAt instanceof Date ? app.updatedAt.getTime() : 0;
    const key = `${str(app.id)}:${updatedAt}`;
    if (this.gateway?.key === key) return this.gateway.value;
    const connection = await this.deps.connections().open(this.connectionId);
    const botToken = connection?.secrets.botToken;
    if (!botToken)
      throw new DiscordApiError(NO_TOKEN, 'The connection has no bot token.');
    const value = this.deps.gatewayFor({
      connectionId: this.connectionId,
      botToken,
      name: str(app.botName) || null,
    });
    this.gateway = { key, value };
    return value;
  }

  /** Opens the Gateway connection the saved connection asks for, closing any other. */
  async connect(): Promise<void> {
    this.disconnect();
    if (!this.deps.options.gateway) return;
    const app = await this.app();
    if (!app?.enabled) return;
    let gateway: DiscordGateway;
    try {
      gateway = await this.gatewayOf(app);
    } catch (error) {
      if (!(error instanceof DiscordApiError && error.code === NO_TOKEN))
        this.connection = { state: 'error', error: 'SECRET_UNAVAILABLE' };
      return;
    }
    this.connection = { state: 'connecting', error: null };
    this.closeConnection = gateway.connect({
      onLifecycle: (event) => this.lifecycle(event),
      onEvent: (event) => this.receive(event),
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
          'The Discord connection failed.',
        );
      },
    });
  }

  disconnect(): void {
    this.closeConnection?.();
    this.channelGuilds.clear();
    this.closeConnection = null;
    this.connection = { state: 'off', error: null };
  }

  private async knownChats(): Promise<MessagingRow[]> {
    return this.root()
      .query.selectFrom('messagingChats')
      .select('chatId')
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .execute();
  }

  /** Guild events have no channel list. Probe only registered channels; outages never remove them. */
  async lifecycle(event: DiscordLifecycleEvent): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    if (event.type === 'GUILD_CREATE') {
      for (const channel of event.channels ?? [])
        this.channelGuilds.set(channel.id, event.id);
      return;
    }
    if (event.type === 'CHANNEL_DELETE') {
      await this.removeChat(event.id);
      this.channelGuilds.delete(event.id);
      return;
    }
    if (event.type === 'CHANNEL_UPDATE') {
      const known = (await this.knownChats()).some(
        (chat) => str(chat.chatId) === event.id,
      );
      if (known)
        await this.renameChat(
          event.id,
          (await this.chatDetails(app, event.id)).name,
        );
      return;
    }
    if (event.type === 'GUILD_DELETE' && event.unavailable) return;
    const gateway = await this.gatewayOf(app);
    for (const group of await this.knownChats()) {
      const chatId = str(group.chatId);
      if (this.channelGuilds.get(chatId) !== event.id) continue;
      if (event.type === 'GUILD_DELETE') {
        // The event is authoritative. Unknown ownership is retained, never guessed from another guild's API errors.
        await this.removeChat(chatId);
        this.channelGuilds.delete(chatId);
      } else if (event.type === 'GUILD_UPDATE') {
        const channel = await gateway.channel(chatId);
        if (channel.name)
          await this.renameChat(chatId, `${event.name} #${channel.name}`);
      }
    }
  }

  /**
   * What the connection hands over. Only a message that mentions the bot or is written in a bound thread is stored;
   * anything else said in a channel is dropped here, unread. A thread's parent is known from its binding, or asked of
   * Discord for a new mention.
   */
  async receive(event: DiscordMessageEvent): Promise<void> {
    if (
      !event.guild_id ||
      event.author.bot ||
      event.webhook_id ||
      !SPOKEN_TYPES.includes(event.type)
    )
      return;
    const app = await this.app();
    if (!app?.enabled) return;
    const mentions = event.mentions ?? [];
    const mentionsBot = mentions.some((user) => user.id === str(app.botUserId));
    const thread = await this.root()
      .query.selectFrom('messagingThreads')
      .select('chatId')
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('rootMessageId', '=', event.channel_id)
      .executeTakeFirst();
    if (!thread && !mentionsBot) return;
    let chatId = str(thread?.chatId);
    let root = event.channel_id;
    if (!thread) {
      const { threadOf } = await (
        await this.gatewayOf(app)
      ).channel(event.channel_id);
      chatId = threadOf ?? event.channel_id;
      root = threadOf ? event.channel_id : event.id;
    }
    this.channelGuilds.set(chatId, event.guild_id);
    this.names.set(event.author.id, {
      at: Date.now(),
      name: displayName(event.author, event.member?.nick),
    });
    const staffRoles = (app.staffRoleIds as string[] | undefined) ?? [];
    await this.store({
      messageId: messageKey(event.channel_id, event.id),
      chatId,
      rootMessageId: root,
      senderId: event.author.id,
      fromOwnTenant: (event.member?.roles ?? []).some((role) =>
        staffRoles.includes(role),
      ),
      mentionsBot,
      messageType: String(event.type),
      content: JSON.stringify({
        text: event.content ?? '',
        files: (event.attachments ?? []).map((file) => ({
          url: file.url ?? '',
          name: file.filename ?? 'attachment',
          size: file.size,
          mimeType: file.content_type,
        })),
        names: Object.fromEntries(
          mentions.map((user) => [
            user.id,
            displayName(user, user.member?.nick),
          ]),
        ),
      }),
      mentions: null,
    });
  }

  protected async send(
    app: MessagingRow,
    target: MessagingSendTarget,
  ): Promise<string> {
    const gateway = await this.gatewayOf(app);
    const { text, uuid } = target;
    const business = this.deps.business();
    const separator = target.messageId.indexOf(':');
    const channelId =
      separator !== -1
        ? target.messageId.slice(0, separator)
        : target.messageId;
    const replyTo =
      separator !== -1 ? target.messageId.slice(separator + 1) : undefined;
    // What a new thread is called is the business's to say, through the outbound message.
    const named = (target.payload as { threadName?: unknown } | null)
      ?.threadName;
    const threadName =
      typeof named === 'string' && named.trim() ? named : 'Support';
    const post = async (
      words: string,
      key: string,
      files?: readonly { filename: string; bytes: Uint8Array }[],
    ) => {
      const input = { channelId, text: words, uuid: key, replyTo, files };
      try {
        return await gateway.post(input);
      } catch (error) {
        if (
          separator !== -1 ||
          !(error instanceof DiscordApiError) ||
          error.code !== UNKNOWN_CHANNEL
        )
          throw error;
      }
      await gateway.startThread({
        channelId: target.chatId,
        messageId: channelId,
        name: threadName,
      });
      return gateway.post(input);
    };
    const { files, missing } = (await business.outboundFiles?.(
      target.payload,
    )) ?? { files: [], missing: 0 };
    let refused = missing;
    let sent = '';
    if (!files.length && text) sent = await post(text, uuid);
    for (let index = 0; index < files.length; index += FILES_PER_MESSAGE) {
      const batch = files.slice(index, index + FILES_PER_MESSAGE);
      const words = index === 0 ? text : '';
      const key = `${uuid}:${index}`;
      try {
        sent = await post(words, key, batch);
      } catch (error) {
        if (!(error instanceof DiscordApiError) || error.code === 'UNREACHABLE')
          throw error;
        refused += batch.length;
        if (words) sent = await post(words, key);
      }
    }
    if (refused) {
      const notice = await business.filesNotSent?.({
        connectionId: this.connectionId,
        text,
        count: refused,
      });
      if (notice) sent = await post(notice, `${uuid}:files`);
    }
    return sent;
  }

  /** Discord has no organizations for a channel to be shared between, so every channel is external and a colleague is told by their role. */
  protected async chatDetails(
    app: MessagingRow,
    chatId: string,
  ): Promise<MessagingChatDetails> {
    const gateway = await this.gatewayOf(app);
    const channel = await gateway.channel(chatId);
    if (channel.guildId) this.channelGuilds.set(chatId, channel.guildId);
    const server = channel.guildId
      ? await gateway.guildName(channel.guildId).catch(() => null)
      : null;
    const name = channel.name ? `#${channel.name}` : null;
    return {
      name: server && name ? `${server} ${name}` : name,
      external: true,
    };
  }

  protected async senderName(
    app: MessagingRow,
    _chatId: string,
    senderId: string,
  ): Promise<string | null> {
    const cached = this.names.get(senderId);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS) return cached.name;
    let name: string | null = null;
    try {
      name = await (await this.gatewayOf(app)).userName(senderId);
    } catch {
      // Unsigned is better than not at all; it is asked again after the wait.
    }
    this.names.set(senderId, { at: Date.now(), name });
    return name;
  }

  protected async read(
    app: MessagingRow,
    message: MessagingRow,
    locale: string,
  ): Promise<string> {
    const {
      text,
      fileCount,
      names,
      files = [],
    } = JSON.parse(str(message.content)) as {
      text: string;
      fileCount?: number;
      files?: DiscordFileRef[];
      names: Record<string, string>;
    };
    const download = async (ref: DiscordFileRef, maxBytes: number) =>
      new File(
        [
          new Uint8Array(
            await (await this.gatewayOf(app)).download(ref.url, maxBytes),
          ),
        ],
        ref.name,
        { type: ref.mimeType ?? 'application/octet-stream' },
      );
    const business = this.deps.business();
    this.downloaded.set(
      message,
      files.length
        ? business.inboundFiles
          ? await business.inboundFiles(files, download)
          : await downloadAll(files, download)
        : { files: [], refused: [] },
    );
    return discordWords({
      text,
      fileCount: fileCount ?? 0,
      botUserId: str(app.botUserId) || null,
      names,
      attachmentNote: fileCount ? await this.deps.attachmentNote(locale) : '',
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
      error instanceof DiscordApiError && PERMANENT_CODES.includes(error.code)
    );
  }

  protected errorCode(error: unknown): string {
    return error instanceof DiscordApiError ? error.code : 'SEND_FAILED';
  }
}

/** Every file up to the default size, when the business sets no policy. */
async function downloadAll(
  refs: readonly DiscordFileRef[],
  download: (ref: DiscordFileRef, maxBytes: number) => Promise<File>,
): Promise<{ files: File[]; refused: MessagingRefusedFile[] }> {
  const files: File[] = [];
  const refused: MessagingRefusedFile[] = [];
  for (const ref of refs) {
    if ((ref.size ?? 0) > DISCORD_DEFAULT_FILE_BYTES) {
      refused.push({ name: ref.name, reason: 'FILE_TOO_LARGE' });
      continue;
    }
    try {
      files.push(await download(ref, DISCORD_DEFAULT_FILE_BYTES));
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
