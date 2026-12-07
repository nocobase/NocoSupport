// Everything asked of Discord, in one place, over its official libraries. The Gateway connection needs no public address,
// which suits a self-hosted deployment; the libraries keep it alive and resume it.

import { createHash } from 'node:crypto';

import { DiscordAPIError, REST } from '@discordjs/rest';
import { WebSocketManager, WebSocketShardEvents } from '@discordjs/ws';
import {
  ApplicationFlags,
  ChannelType,
  GatewayDispatchEvents,
  GatewayIntentBits,
  PermissionFlagsBits,
  Routes,
  type APIApplication,
  type APIChannel,
  type APIGuild,
  type APIMessage,
  type APIThreadChannel,
  type APIUser,
} from 'discord-api-types/v10';

import { splitMessage } from './content.js';

export const DISCORD_UNREACHABLE = 'UNREACHABLE';
export const UNKNOWN_CHANNEL = '10003';
const THREAD_ALREADY_CREATED = '160004';
/** Discord's longest wait before archiving a quiet thread, in minutes. Writing in an archived one brings it back. */
const THREAD_ARCHIVE_MINUTES = 10080;
const NONCE_LENGTH = 25;
const THREAD_NAME_LENGTH = 100;
const INTENTS =
  GatewayIntentBits.Guilds |
  GatewayIntentBits.GuildMessages |
  GatewayIntentBits.MessageContent;
/** What the bot needs in a channel for chat: to read it, answer, and open a ticket's thread. */
const CHAT_PERMISSIONS =
  PermissionFlagsBits.ViewChannel |
  PermissionFlagsBits.SendMessages |
  PermissionFlagsBits.CreatePublicThreads |
  PermissionFlagsBits.SendMessagesInThreads |
  PermissionFlagsBits.ReadMessageHistory |
  PermissionFlagsBits.AttachFiles;
/** What the bot needs in a channel to post a notification there: to see it, and to send a message with an embed. */
const NOTIFY_PERMISSIONS =
  PermissionFlagsBits.ViewChannel |
  PermissionFlagsBits.SendMessages |
  PermissionFlagsBits.EmbedLinks;
const ADMINISTRATOR = PermissionFlagsBits.Administrator;
/** The channels a notification can be posted in: text and announcement channels. */
const POSTABLE_TYPES: readonly number[] = [
  ChannelType.GuildText,
  ChannelType.GuildAnnouncement,
];
const THREAD_TYPES: readonly number[] = [
  ChannelType.AnnouncementThread,
  ChannelType.PublicThread,
  ChannelType.PrivateThread,
];

/** Reads a remote file with a hard bound, including chunked responses without Content-Length. */
export async function readLimited(
  response: Response,
  maxBytes: number,
): Promise<Uint8Array> {
  if (!response.ok) throw new Error('FILE_NOT_FETCHED');
  if (Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw new Error('FILE_TOO_LARGE');
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) throw new Error('FILE_TOO_LARGE');
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(chunks);
}

/** What Discord answered, or `UNREACHABLE` when it could not be asked; `code` is Discord's own error code. */
export class DiscordApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function failure(error: unknown): DiscordApiError {
  if (error instanceof DiscordAPIError)
    return new DiscordApiError(String(error.code), error.message);
  return new DiscordApiError(
    DISCORD_UNREACHABLE,
    error instanceof Error ? error.message : 'Discord could not be reached.',
  );
}

/**
 * The link that adds the bot to a server with what the connection's switched-on capabilities need: chat (`messaging`),
 * notifications (`notifications`), or both. Chat's permissions when neither is given.
 */
export function inviteUrl(
  applicationId: string,
  capabilities: readonly string[] = ['messaging'],
): string {
  let permissions = 0n;
  if (capabilities.includes('messaging')) permissions |= CHAT_PERMISSIONS;
  if (capabilities.includes('notifications')) permissions |= NOTIFY_PERMISSIONS;
  const query = new URLSearchParams({
    client_id: applicationId,
    scope: 'bot',
    permissions: (permissions || CHAT_PERMISSIONS).toString(),
  });
  return `https://discord.com/oauth2/authorize?${query.toString()}`;
}

export interface DiscordUser {
  readonly id: string;
  readonly username?: string;
  readonly global_name?: string | null;
  readonly bot?: boolean;
  readonly member?: { readonly nick?: string | null };
}

export interface DiscordMessageEvent {
  readonly id: string;
  readonly channel_id: string;
  readonly guild_id?: string;
  readonly type: number;
  readonly author: DiscordUser;
  readonly member?: {
    readonly nick?: string | null;
    readonly roles?: readonly string[];
  };
  readonly webhook_id?: string;
  readonly content?: string;
  readonly mentions?: readonly DiscordUser[];
  readonly attachments?: readonly {
    readonly url?: string;
    readonly filename?: string;
    readonly content_type?: string;
    readonly size?: number;
  }[];
}

export type DiscordLifecycleEvent =
  | {
      readonly type: 'GUILD_CREATE';
      readonly id: string;
      readonly channels?: readonly { readonly id: string }[];
    }
  | { readonly type: 'CHANNEL_UPDATE' | 'CHANNEL_DELETE'; readonly id: string }
  | {
      readonly type: 'GUILD_UPDATE';
      readonly id: string;
      readonly name: string;
    }
  | {
      readonly type: 'GUILD_DELETE';
      readonly id: string;
      readonly unavailable?: boolean;
    };

/** Who a bot token belongs to, as Discord says. */
export interface DiscordBotIdentity {
  readonly userId: string;
  readonly name: string;
  readonly applicationId: string;
  /** Whether the Message Content intent is on, without which the bot reads no words. */
  readonly readsMessages: boolean;
}

/** A server the bot has been added to. */
export interface DiscordServer {
  readonly id: string;
  readonly name: string;
  /** The server's icon hash, for its image on Discord's CDN; null for a server without one. */
  readonly icon: string | null;
}

/** A server's channels the bot can post a notification in. */
export interface DiscordPostableServer {
  readonly serverId: string;
  readonly serverName: string;
  readonly channels: readonly { readonly id: string; readonly name: string }[];
}

interface PermissionOverwrite {
  readonly id: string;
  /** 0 for a role, 1 for a member. */
  readonly type: number;
  readonly allow: string;
  readonly deny: string;
}

interface GuildChannel {
  readonly id: string;
  readonly type: number;
  readonly name?: string | null;
  readonly position?: number;
  readonly permission_overwrites?: readonly PermissionOverwrite[];
}

/**
 * The bot's permissions in a channel, as Discord works them out: the server's @everyone role and the bot's roles, then
 * the channel's overwrites for @everyone, for the bot's roles together, and for the bot itself.
 */
function channelPermissions(input: {
  readonly guildId: string;
  readonly botId: string;
  readonly ownerId: string | undefined;
  readonly roles: ReadonlyMap<string, bigint>;
  readonly memberRoles: readonly string[];
  readonly channel: GuildChannel;
}): bigint {
  if (input.ownerId === input.botId) return ~0n;
  let base = input.roles.get(input.guildId) ?? 0n;
  for (const role of input.memberRoles) base |= input.roles.get(role) ?? 0n;
  if ((base & ADMINISTRATOR) !== 0n) return ~0n;
  const overwrites = input.channel.permission_overwrites ?? [];
  const everyone = overwrites.find(
    (overwrite) => overwrite.id === input.guildId,
  );
  if (everyone) base = (base & ~BigInt(everyone.deny)) | BigInt(everyone.allow);
  let allow = 0n;
  let deny = 0n;
  for (const overwrite of overwrites)
    if (overwrite.type === 0 && input.memberRoles.includes(overwrite.id)) {
      allow |= BigInt(overwrite.allow);
      deny |= BigInt(overwrite.deny);
    }
  base = (base & ~deny) | allow;
  const own = overwrites.find(
    (overwrite) => overwrite.type === 1 && overwrite.id === input.botId,
  );
  if (own) base = (base & ~BigInt(own.deny)) | BigInt(own.allow);
  return base;
}

export interface DiscordConnectionCallbacks {
  readonly onLifecycle: (event: DiscordLifecycleEvent) => Promise<void>;
  readonly onEvent: (event: DiscordMessageEvent) => Promise<void>;
  readonly onReady: () => void;
  readonly onError: (error: Error) => void;
}

export class DiscordGateway {
  private readonly rest: REST;

  constructor(
    private readonly token: string,
    private readonly apiUrl: string | undefined,
  ) {
    // The service retries on its own schedule, so one rate limit never holds up a whole run.
    this.rest = new REST({
      version: '10',
      retries: 0,
      rejectOnRateLimit: () => true,
      ...(apiUrl ? { api: apiUrl } : {}),
    }).setToken(token);
  }

  private async call<T>(work: () => Promise<unknown>): Promise<T> {
    try {
      return (await work()) as T;
    } catch (error) {
      throw failure(error);
    }
  }

  /** Proves the token works, and says who the bot is and whether it may read what people write. */
  async bot(): Promise<DiscordBotIdentity> {
    // Asked together: each is a round trip to Discord, which can take seconds.
    const [user, application] = await Promise.all([
      this.call<APIUser>(() => this.rest.get(Routes.user('@me'))),
      this.call<APIApplication>(() =>
        this.rest.get(Routes.currentApplication()),
      ),
    ]);
    const flags = application.flags;
    return {
      userId: user.id,
      name: user.global_name ?? user.username,
      applicationId: application.id,
      readsMessages:
        // Discord uses the first of these from 100 servers up, the second below.
        (flags & ApplicationFlags.GatewayMessageContent) !== 0 ||
        (flags & ApplicationFlags.GatewayMessageContentLimited) !== 0,
    };
  }

  /** The servers the bot has been added to, the first 200 as Discord lists them. */
  async servers(): Promise<DiscordServer[]> {
    const guilds = await this.call<
      { id: string; name: string; icon?: string | null }[]
    >(() => this.rest.get(Routes.userGuilds()));
    return guilds.map((guild) => ({
      id: guild.id,
      name: guild.name,
      icon: guild.icon ?? null,
    }));
  }

  /**
   * The text and announcement channels of each server the bot is in where it may see the channel, send messages and
   * embed links, each server's by position. A server with none is left out.
   */
  async postableChannels(): Promise<DiscordPostableServer[]> {
    const bot = await this.call<APIUser>(() =>
      this.rest.get(Routes.user('@me')),
    );
    // Each server's three reads at once, and the servers at once: @discordjs/rest queues them by Discord's rate limits.
    const servers = await Promise.all(
      (await this.servers()).map(async (server) => {
        const [guild, member, channels] = await Promise.all([
          this.call<APIGuild>(() => this.rest.get(Routes.guild(server.id))),
          this.call<{ roles?: string[] }>(() =>
            this.rest.get(Routes.guildMember(server.id, bot.id)),
          ),
          this.call<GuildChannel[]>(() =>
            this.rest.get(Routes.guildChannels(server.id)),
          ),
        ]);
        const roles = new Map(
          (guild.roles ?? []).map((role): [string, bigint] => [
            role.id,
            BigInt(role.permissions),
          ]),
        );
        const postable = channels
          .filter((channel) => POSTABLE_TYPES.includes(channel.type))
          .filter(
            (channel) =>
              (channelPermissions({
                guildId: server.id,
                botId: bot.id,
                ownerId: guild.owner_id,
                roles,
                memberRoles: member.roles ?? [],
                channel,
              }) &
                NOTIFY_PERMISSIONS) ===
              NOTIFY_PERMISSIONS,
          )
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
          .map((channel) => ({ id: channel.id, name: channel.name ?? '' }));
        return {
          serverId: server.id,
          serverName: guild.name || server.name,
          channels: postable,
        };
      }),
    );
    return servers.filter((server) => server.channels.length > 0);
  }

  /** What a channel is called and, when it is a thread, the channel it belongs to. */
  async channel(channelId: string): Promise<{
    name: string | null;
    guildId: string | null;
    threadOf: string | null;
  }> {
    const channel = await this.call<APIChannel>(() =>
      this.rest.get(Routes.channel(channelId)),
    );
    const { guild_id: guildId, parent_id: parentId } = channel as {
      guild_id?: string;
      parent_id?: string | null;
    };
    return {
      name: channel.name ?? null,
      guildId: guildId ?? null,
      threadOf: THREAD_TYPES.includes(channel.type) ? (parentId ?? null) : null,
    };
  }

  async guildName(guildId: string): Promise<string | null> {
    const guild = await this.call<APIGuild>(() =>
      this.rest.get(Routes.guild(guildId)),
    );
    return guild.name;
  }

  async userName(userId: string): Promise<string | null> {
    const user = await this.call<APIUser>(() =>
      this.rest.get(Routes.user(userId)),
    );
    return user.global_name ?? user.username;
  }

  /** Opens a thread on a message, whose id it then shares. One that is already there is as good. */
  async startThread(input: {
    readonly channelId: string;
    readonly messageId: string;
    readonly name: string;
  }): Promise<void> {
    try {
      await this.call<APIThreadChannel>(() =>
        this.rest.post(Routes.threads(input.channelId, input.messageId), {
          body: {
            name: input.name.slice(0, THREAD_NAME_LENGTH),
            auto_archive_duration: THREAD_ARCHIVE_MINUTES,
          },
        }),
      );
    } catch (error) {
      if (
        !(error instanceof DiscordApiError) ||
        error.code !== THREAD_ALREADY_CREATED
      )
        throw error;
    }
  }

  /**
   * Sends a text, in as many messages as it takes, and answers the last one's id. A reply mentions nobody, whatever its
   * words say. The nonce makes a repeat within Discord's few minutes return the first; a later retry can still repeat it.
   */
  async post(input: {
    readonly channelId: string;
    readonly text: string;
    readonly uuid: string;
    readonly replyTo?: string;
    readonly files?: readonly { filename: string; bytes: Uint8Array }[];
  }): Promise<string> {
    let sent = '';
    const parts = splitMessage(input.text);
    for (const [index, content] of parts.entries()) {
      const message = await this.call<APIMessage>(() =>
        this.rest.post(Routes.channelMessages(input.channelId), {
          ...(index === parts.length - 1 && input.files?.length
            ? {
                files: input.files.map((file) => ({
                  name: file.filename,
                  data: Buffer.from(file.bytes),
                })),
              }
            : {}),
          body: {
            content,
            nonce: createHash('sha256')
              .update(`${input.uuid}:${index}`)
              .digest('base64url')
              .slice(0, NONCE_LENGTH),
            enforce_nonce: true,
            allowed_mentions: { parse: [] },
            ...(input.replyTo
              ? {
                  message_reference: {
                    message_id: input.replyTo,
                    fail_if_not_exists: false,
                  },
                }
              : {}),
          },
        }),
      );
      sent = message.id;
    }
    return sent;
  }

  async download(url: string, maxBytes: number): Promise<Uint8Array> {
    const parsed = new URL(url);
    const local = this.apiUrl && parsed.origin === new URL(this.apiUrl).origin;
    if (
      !local &&
      (parsed.protocol !== 'https:' ||
        !['cdn.discordapp.com', 'media.discordapp.net'].includes(
          parsed.hostname,
        ))
    )
      throw new Error('FILE_NOT_FETCHED');
    return readLimited(
      await fetch(url, {
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      }),
      maxBytes,
    );
  }

  /** Opens the Gateway connection; what it answers closes it. Discord does not send a missed event again. */
  connect(callbacks: DiscordConnectionCallbacks): () => void {
    const manager = new WebSocketManager({
      token: this.token,
      intents: INTENTS,
      rest: this.rest,
    });
    const failed = (error: unknown) => {
      callbacks.onError(
        error instanceof Error ? error : new Error('The connection failed.'),
      );
    };
    manager.on(WebSocketShardEvents.Dispatch, (packet) => {
      if (packet.t === GatewayDispatchEvents.MessageCreate)
        void callbacks
          .onEvent(packet.d as unknown as DiscordMessageEvent)
          .catch(failed);
      else if (
        [
          GatewayDispatchEvents.GuildCreate,
          GatewayDispatchEvents.ChannelUpdate,
          GatewayDispatchEvents.ChannelDelete,
          GatewayDispatchEvents.GuildUpdate,
          GatewayDispatchEvents.GuildDelete,
        ].includes(packet.t)
      )
        void callbacks
          .onLifecycle({ ...packet.d, type: packet.t } as DiscordLifecycleEvent)
          .catch(failed);
    });
    manager.on(WebSocketShardEvents.Ready, callbacks.onReady);
    manager.on(WebSocketShardEvents.Resumed, callbacks.onReady);
    manager.on(WebSocketShardEvents.Error, failed);
    void manager.connect().catch(failed);
    return () => {
      void Promise.resolve(manager.destroy()).catch(() => undefined);
    };
  }
}
