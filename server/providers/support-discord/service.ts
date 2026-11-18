import type { ServerFileRepositoryManager } from '@nocobase/app-plugin-file/server';
import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import { imReply, scriptLanguage } from '../../support/im-auto-replies.js';
import {
  fetchChatFiles,
  replyFiles,
  storeImFiles,
  type RefusedImFile,
  type StoredImFiles,
  type ChatFileRef,
} from '../support-im/files.js';
import { ticketLabel } from '../../support/inbox.js';
import { parseJson } from '../../support/ticket-rows.js';
import {
  ImChannelService,
  str,
  type ImLogger,
  type Row,
} from '../support-im/service.js';
import { discordWords } from './content.js';
import {
  DEMO_DISCORD_TOKEN,
  DEMO_DISCORD_BOT_ID,
  DEMO_DISCORD_STAFF_ROLE_ID,
  DemoDiscordGateway,
} from './demo-gateway.js';
import {
  DiscordApiError,
  DiscordGateway,
  UNKNOWN_CHANNEL,
  type DiscordMessageEvent,
  type DiscordLifecycleEvent,
  type DiscordUser,
} from './gateway.js';

// Discord as a group channel. A ticket lives in a thread: one the bot opens on the message that mentioned it, sharing that
// message's id, or the thread that message was already in. So a thread's id is what `rootMessageId` holds, and a stored
// message's own id says which channel it was written in.

export const DISCORD_SECRET_PURPOSE = 'support.discord';
export const DISCORD_APP_ID = 'default';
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

export interface DiscordOptions {
  /** Where the API is, in place of Discord's own: for tests. */
  readonly apiUrl?: string;
  /** Opens the Gateway connection on start; off in tests that hand events to `receive`. */
  readonly gateway: boolean;
}

const messageKey = (channelId: string, id: string) => `${channelId}:${id}`;

/** A person's name as a message says it: their name in that server first. */
const displayName = (
  user: DiscordUser,
  nick: string | null | undefined,
): string | null => nick || user.global_name || user.username || null;

export class SupportDiscordService extends ImChannelService {
  readonly provider = 'discord';
  private gateway: { key: string; value: DiscordGateway } | null = null;
  private readonly channelGuilds = new Map<string, string>();
  private readonly downloaded = new WeakMap<
    Row,
    { files: File[]; refused: RefusedImFile[] }
  >();
  private closeConnection: (() => void) | null = null;
  private readonly names = new Map<
    string,
    { at: number; name: string | null }
  >();

  constructor(
    database: DatabaseManager,
    private readonly secrets: SecretsService,
    runtime: () => LifecycleRuntime,
    private readonly files: ServerFileRepositoryManager,
    private readonly options: DiscordOptions,
    logger: ImLogger,
  ) {
    super(database, runtime, logger);
  }

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  private sealOptions() {
    return { purpose: DISCORD_SECRET_PURPOSE, aad: [DISCORD_APP_ID] };
  }

  seal(token: string): string {
    return this.secrets.seal(token, this.sealOptions());
  }

  open(sealed: string): string {
    return this.secrets.open(sealed, this.sealOptions());
  }

  gatewayFor(token: string, botName = 'NocoBase Support'): DiscordGateway {
    if (token === DEMO_DISCORD_TOKEN) return new DemoDiscordGateway(botName);
    return new DiscordGateway(token, this.options.apiUrl);
  }

  isDemoApp(app: Row): boolean {
    try {
      return this.open(str(app.botToken)) === DEMO_DISCORD_TOKEN;
    } catch {
      return false;
    }
  }

  /** A disconnected Discord app has no row; an existing connection is always preserved. */
  async createDemoConnection(
    connection: DatabaseConnection,
    input: { readonly serviceUserId: string; readonly botName: string },
  ): Promise<string | null> {
    if (!this.canSeal) return null;
    const existing = await connection.query
      .selectFrom('supportDiscordApps')
      .select('id')
      .where('id', '=', DISCORD_APP_ID)
      .executeTakeFirst();
    if (existing) return null;
    const now = new Date();
    await connection.query
      .insertInto('supportDiscordApps')
      .values({
        id: DISCORD_APP_ID,
        botToken: this.seal(DEMO_DISCORD_TOKEN),
        botUserId: DEMO_DISCORD_BOT_ID,
        applicationId: DEMO_DISCORD_BOT_ID,
        botName: input.botName,
        staffRoleIds: [DEMO_DISCORD_STAFF_ROLE_ID],
        serviceUserId: input.serviceUserId,
        enabled: true,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    return DISCORD_APP_ID;
  }

  async app(): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom('supportDiscordApps')
      .selectAll()
      .where('id', '=', DISCORD_APP_ID)
      .executeTakeFirst();
  }

  private gatewayOf(app: Row): DiscordGateway {
    const key = str(app.botToken);
    if (this.gateway?.key !== key)
      this.gateway = {
        key,
        value: this.gatewayFor(this.open(key), str(app.botName)),
      };
    return this.gateway.value;
  }

  /** Opens the connection the saved settings ask for, closing any other. */
  async connect(): Promise<void> {
    this.disconnect();
    const app = await this.app();
    if (!app?.enabled || !this.options.gateway) return;
    let gateway: DiscordGateway;
    try {
      gateway = this.gatewayOf(app);
    } catch {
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
          { error: error.message },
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
      await this.removeGroup(event.id);
      this.channelGuilds.delete(event.id);
      return;
    }
    if (event.type === 'CHANNEL_UPDATE') {
      const known = await this.root()
        .query.selectFrom('supportImGroups')
        .select('chatId')
        .where('provider', '=', this.provider)
        .where('chatId', '=', event.id)
        .executeTakeFirst();
      if (known)
        await this.renameGroup(
          event.id,
          (await this.groupDetails(app, event.id)).name,
        );
      return;
    }
    if (event.type === 'GUILD_DELETE' && event.unavailable) return;
    const gateway = this.gatewayOf(app);
    const groups = await this.root()
      .query.selectFrom('supportImGroups')
      .select('chatId')
      .where('provider', '=', this.provider)
      .execute();
    for (const group of groups) {
      const chatId = str(group.chatId);
      if (this.channelGuilds.get(chatId) !== event.id) continue;
      if (event.type === 'GUILD_DELETE') {
        // The event is authoritative. Unknown ownership is retained, never guessed from another guild's API errors.
        await this.removeGroup(chatId);
        this.channelGuilds.delete(chatId);
      } else if (event.type === 'GUILD_UPDATE') {
        const channel = await gateway.channel(chatId);
        if (channel.name)
          await this.renameGroup(chatId, `${event.name} #${channel.name}`);
      }
    }
  }

  /**
   * What the connection hands over. Only what concerns a ticket is written; anything else said in a channel is dropped
   * here, unread and unstored. A thread's parent is known from its ticket, or asked of Discord for a new mention.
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
      .query.selectFrom('supportImThreads')
      .select('chatId')
      .where('provider', '=', this.provider)
      .where('rootMessageId', '=', event.channel_id)
      .executeTakeFirst();
    if (!thread && !mentionsBot) return;
    let chatId = str(thread?.chatId);
    let root = event.channel_id;
    if (!thread) {
      const { threadOf } = await this.gatewayOf(app).channel(event.channel_id);
      chatId = threadOf ?? event.channel_id;
      root = threadOf ? event.channel_id : event.id;
    }
    this.channelGuilds.set(chatId, event.guild_id);
    this.names.set(event.author.id, {
      at: Date.now(),
      name: displayName(event.author, event.member?.nick),
    });
    const staffRoles = parseJson<string[]>(app.staffRoleIds) ?? [];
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

  /** What a new thread is called: the ticket's number and title, which is all a customer needs to tell threads apart. */
  private async threadName(rootMessageId: string): Promise<string> {
    const ticket = await this.root()
      .query.selectFrom('supportImThreads')
      .innerJoin('tickets', 'tickets.id', 'supportImThreads.ticketId')
      .select(['tickets.number', 'tickets.title'])
      .where('supportImThreads.provider', '=', this.provider)
      .where('supportImThreads.rootMessageId', '=', rootMessageId)
      .executeTakeFirst();
    return ticket
      ? `${ticketLabel(ticket.number)} ${str(ticket.title)}`
      : 'Support';
  }

  protected async send(
    app: Row,
    target: {
      chatId: string;
      messageId: string;
      text: string;
      uuid: string;
      payload?: unknown;
    },
  ): Promise<string> {
    const gateway = this.gatewayOf(app);
    const { text, uuid } = target;
    const separator = target.messageId.indexOf(':');
    const channelId =
      separator !== -1
        ? target.messageId.slice(0, separator)
        : target.messageId;
    const replyTo =
      separator !== -1 ? target.messageId.slice(separator + 1) : undefined;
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
        name: await this.threadName(channelId),
      });
      return gateway.post(input);
    };
    const { files, missing } = await replyFiles(this.root(), target.payload);
    let refused = missing;
    let sent = '';
    if (!files.length && text) sent = await post(text, uuid);
    for (let index = 0; index < files.length; index += 10) {
      const batch = files.slice(index, index + 10);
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
    if (refused)
      sent = await post(
        await imReply(
          this.root(),
          this.provider,
          'filesNotSent',
          scriptLanguage(text),
          { count: refused },
        ),
        `${uuid}:files`,
      );
    return sent;
  }

  /** Discord has no organizations for a channel to be shared between, so every channel is external and a colleague is told by their role. */
  protected async groupDetails(app: Row, chatId: string) {
    const gateway = this.gatewayOf(app);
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
    app: Row,
    _chatId: string,
    senderId: string,
  ): Promise<string | null> {
    const cached = this.names.get(senderId);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS) return cached.name;
    let name: string | null = null;
    try {
      name = await this.gatewayOf(app).userName(senderId);
    } catch {
      // Unsigned is better than not at all; it is asked again after the wait.
    }
    this.names.set(senderId, { at: Date.now(), name });
    return name;
  }

  protected async wordsOf(
    app: Row,
    message: Row,
    locale: unknown,
  ): Promise<string> {
    const {
      text,
      fileCount,
      names,
      files = [],
    } = JSON.parse(str(message.content)) as {
      text: string;
      fileCount?: number;
      files?: ChatFileRef[];
      names: Record<string, string>;
    };
    this.downloaded.set(
      message,
      await fetchChatFiles(
        this.root(),
        files,
        async (ref, maxBytes) =>
          new File(
            [
              new Uint8Array(
                await this.gatewayOf(app).download(ref.url, maxBytes),
              ),
            ],
            ref.name,
            { type: ref.mimeType ?? 'application/octet-stream' },
          ),
      ),
    );
    return discordWords({
      text,
      fileCount: fileCount ?? 0,
      botUserId: str(app.botUserId) || null,
      names,
      locale,
    });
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
      error instanceof DiscordApiError && PERMANENT_CODES.includes(error.code)
    );
  }

  protected errorCode(error: unknown): string {
    return error instanceof DiscordApiError ? error.code : 'SEND_FAILED';
  }
}
