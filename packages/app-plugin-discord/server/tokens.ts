import type { MessagingRefusedFile } from '@nocobase/app-plugin-messaging/server';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { DiscordChannel } from './channel.js';
import type {
  DiscordBotIdentity,
  DiscordGateway,
  DiscordPostableServer,
} from './gateway.js';

/** What a gateway is made for: a saved connection's, or a token being checked before it is saved. */
export interface DiscordGatewayInput {
  /** The connection's id; null for a token not saved yet. */
  readonly connectionId: string | null;
  readonly botToken: string;
  /** The connection's name, or what the business calls the bot. */
  readonly name: string | null;
}

/** A file to send with an outbound message. */
export interface DiscordOutboundFile {
  readonly filename: string;
  readonly bytes: Uint8Array;
}

/** A file a received message brought, as Discord describes it. */
export interface DiscordFileRef {
  readonly url: string;
  readonly name: string;
  readonly size?: number;
  readonly mimeType?: string;
}

/**
 * What the business that uses Discord adds, through `discordToken.use()`. Every member is optional; the plugin works
 * without any.
 */
export interface DiscordBusiness {
  /** The locale a newly seen chat is kept with; `en-US` when not given. */
  chatLocale?(connectionId: string): string;
  /**
   * A gateway to use in place of Discord's own for this token, such as a demonstration that never reaches Discord.
   * Answer `undefined` for the real one.
   */
  gateway?(input: DiscordGatewayInput): DiscordGateway | undefined;
  /** The files an outbound message carries, read from its payload; `missing` counts those that could not be read. */
  outboundFiles?(payload: unknown): Promise<{
    readonly files: readonly DiscordOutboundFile[];
    readonly missing: number;
  }>;
  /**
   * What to post in the thread when `count` files of an outbound message were not sent (refused by Discord or missing).
   * Nothing is posted when it answers null or is not given.
   */
  filesNotSent?(input: {
    readonly connectionId: string;
    /** The words the message was sent with, to say it in their language. */
    readonly text: string;
    readonly count: number;
  }): Promise<string | null>;
  /**
   * Downloads a received message's files under the business's policy (count, size, type), each refused one with why.
   * Without it, every file up to `DISCORD_DEFAULT_FILE_BYTES` is downloaded.
   */
  inboundFiles?(
    refs: readonly DiscordFileRef[],
    download: (ref: DiscordFileRef, maxBytes: number) => Promise<File>,
  ): Promise<{
    readonly files: readonly File[];
    readonly refused: readonly MessagingRefusedFile[];
  }>;
}

export interface DiscordService {
  /** The REST client of a saved Discord connection, for reading channels and messages without the Gateway. */
  client(connectionId: string): Promise<DiscordGateway>;
  /**
   * The text and announcement channels a bot connection can post a notification in, grouped by server: where the bot
   * may see the channel, send messages and embed links. Throws `DiscordError` `CONNECTION_NOT_FOUND` (no Discord bot
   * connection), `NOTIFICATIONS_OFF` or `BOT_TOKEN_MISSING`, and `DiscordApiError` when Discord refuses or cannot be
   * reached.
   */
  postableChannels(
    connectionId: string,
  ): Promise<readonly DiscordPostableServer[]>;
  /** The messaging channel of a connection, added to the messaging service the first time it is asked for. */
  channel(connectionId: string): DiscordChannel;
  /** The channels made so far, one per connection. */
  channels(): readonly DiscordChannel[];
  /** Checks a bot token with Discord before it is saved, and says whose it is. Throws `DiscordApiError`. */
  inspect(
    botToken: string,
    options?: { readonly name?: string | null },
  ): Promise<DiscordBotIdentity>;
  /** The gateway for a token, as the business's `gateway` hook or Discord's own. */
  gatewayFor(input: DiscordGatewayInput): DiscordGateway;
  /** Adds what the business supplies; a later call replaces the hooks it names. */
  use(business: DiscordBusiness): void;
  readonly business: DiscordBusiness;
}

export const discordToken: ServiceToken<DiscordService> =
  createServiceToken<DiscordService>('@nocobase/app-plugin-discord/service');
