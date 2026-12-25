import {
  hasCapability,
  type ConnectionPlatform,
  type ConnectionsService,
  type OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import {
  MESSAGING_CAPABILITY,
  type MessagingLogger,
  type MessagingService,
} from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';
import { z } from 'zod';

import { DISCORD_PLATFORM, DiscordChannel } from '../channel.js';
import { NOTIFICATIONS_CAPABILITY } from '../constants.js';
import { DiscordError } from '../errors.js';
import {
  DiscordGateway,
  type DiscordBotIdentity,
  type DiscordPostableServer,
} from '../gateway.js';
import type {
  DiscordBusiness,
  DiscordGatewayInput,
  DiscordService,
} from '../tokens.js';

/** How long a bot connection's postable channels are kept before Discord is asked again. */
const POSTABLE_TTL_MS = 60_000;
export interface DiscordServiceOptions {
  /** Opens the Gateway connection for each enabled connection; off on a process that should not receive events. */
  readonly gateway: boolean;
  /** Where the Discord API is, in place of Discord's own: for tests. */
  readonly apiUrl?: string;
}

export interface DiscordServiceDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly messaging: () => MessagingService;
  readonly logger: MessagingLogger;
  readonly options: DiscordServiceOptions;
  readonly attachmentNote: (locale: string) => Promise<string>;
}

/** A role ID, as Discord shows it with Developer Mode on. */
const ROLE_ID = /^\d{17,20}$/;

/** The non-secret settings of a Discord connection. */
export const discordSettingsSchema: z.ZodType<Record<string, unknown>> =
  z.strictObject({
    staffRoleIds: z.array(z.string().regex(ROLE_ID)).max(50).default([]),
  });

export class DefaultDiscordService implements DiscordService {
  private readonly made = new Map<string, DiscordChannel>();
  private hooks: DiscordBusiness = {};

  constructor(private readonly deps: DiscordServiceDeps) {}

  /** Where the Discord API is when configured in place of Discord's own, for tests. */
  get apiUrl(): string | undefined {
    return this.deps.options.apiUrl;
  }

  get business(): DiscordBusiness {
    return this.hooks;
  }

  use(business: DiscordBusiness): void {
    this.hooks = { ...this.hooks, ...business };
  }

  gatewayFor(input: DiscordGatewayInput): DiscordGateway {
    return (
      this.hooks.gateway?.(input) ??
      new DiscordGateway(input.botToken, this.deps.options.apiUrl)
    );
  }

  inspect(
    botToken: string,
    options: { readonly name?: string | null } = {},
  ): Promise<DiscordBotIdentity> {
    return this.gatewayFor({
      connectionId: null,
      botToken,
      name: options.name ?? null,
    }).bot();
  }

  channel(connectionId: string): DiscordChannel {
    let channel = this.made.get(connectionId);
    if (!channel) {
      channel = new DiscordChannel(connectionId, {
        database: this.deps.database,
        connections: this.deps.connections,
        logger: this.deps.logger,
        options: { gateway: this.deps.options.gateway },
        business: () => this.hooks,
        gatewayFor: (input) => this.gatewayFor(input),
        attachmentNote: this.deps.attachmentNote,
      });
      this.made.set(connectionId, channel);
      this.deps.messaging().addChannel(channel);
    }
    return channel;
  }

  channels(): readonly DiscordChannel[] {
    return [...this.made.values()];
  }

  async client(connectionId: string): Promise<DiscordGateway> {
    const connection = await this.deps.connections().open(connectionId);
    if (connection?.platform !== DISCORD_PLATFORM)
      throw new Error(`No Discord connection ${connectionId}.`);
    const botToken = connection.secrets.botToken;
    if (!botToken)
      throw new Error(`Discord connection ${connectionId} has no bot token.`);
    return this.gatewayFor({
      connectionId,
      botToken,
      name: connection.name,
    });
  }

  async postableChannels(
    connectionId: string,
  ): Promise<readonly DiscordPostableServer[]> {
    const connection = await this.deps.connections().open(connectionId);
    if (connection?.platform !== DISCORD_PLATFORM)
      throw new DiscordError(
        'CONNECTION_NOT_FOUND',
        `No Discord bot connection ${connectionId}.`,
      );
    if (!hasCapability(connection, NOTIFICATIONS_CAPABILITY))
      throw new DiscordError(
        'NOTIFICATIONS_OFF',
        'Switch on notifications for this Discord connection first.',
      );
    const botToken = connection.secrets.botToken;
    if (!botToken)
      throw new DiscordError(
        'BOT_TOKEN_MISSING',
        'This Discord connection has no bot token.',
      );
    // Read once a minute at most for a connection as it is saved: Discord answers these slowly and rate-limits them,
    // and a settings page and its dialog ask together.
    const key = `${connectionId}:${String(connection.updatedAt)}`;
    const kept = this.postable.get(connectionId);
    if (kept?.key === key && kept.until > Date.now()) return kept.servers;
    const pending = this.gatewayFor({
      connectionId,
      botToken,
      name: connection.name,
    }).postableChannels();
    this.postable.set(connectionId, {
      key,
      until: Date.now() + POSTABLE_TTL_MS,
      servers: pending,
    });
    // A failed read is not kept.
    pending.catch(() => {
      if (this.postable.get(connectionId)?.servers === pending)
        this.postable.delete(connectionId);
    });
    return pending;
  }

  /** Each bot connection's postable channels as last read, while they are fresh. */
  private readonly postable = new Map<
    string,
    {
      readonly key: string;
      readonly until: number;
      readonly servers: Promise<readonly DiscordPostableServer[]>;
    }
  >();

  /** Lets go of a deleted connection's channel: closed, and no longer asked for what waits. */
  removeChannel(connectionId: string): void {
    this.made.get(connectionId)?.disconnect();
    this.made.delete(connectionId);
    this.postable.delete(connectionId);
    this.deps.messaging().removeChannel?.(DISCORD_PLATFORM, connectionId);
  }

  /** Every channel's Gateway connection closed, as on shutdown. */
  disconnectAll(): void {
    for (const channel of this.made.values()) channel.disconnect();
  }

  /** The `discord` connection platform. */
  platform(): ConnectionPlatform {
    return {
      id: DISCORD_PLATFORM,
      // Two-way chat and posting notifications, both on for a new connection: nothing is posted until a business names
      // the connection as a target, so being on costs nothing. Chat switched off, nothing is received or sent.
      capabilities: [
        { id: MESSAGING_CAPABILITY },
        { id: NOTIFICATIONS_CAPABILITY },
      ],
      secretFields: ['botToken'],
      settingsSchema: discordSettingsSchema,
      test: async (connection: OpenConnection) => {
        const botToken = connection.secrets.botToken;
        if (!botToken)
          throw new Error('BOT_TOKEN_MISSING: Enter the bot token.');
        const gateway = this.gatewayFor({
          connectionId: connection.id,
          botToken,
          name: connection.name,
        });
        // Who the bot is and where it has been added, asked together: each is a round trip to Discord, which can take
        // seconds, and a person waits on this after every save. Not knowing the servers does not fail the test: the
        // token works.
        const [bot, servers] = await Promise.all([
          gateway.bot(),
          gateway.servers().catch((): undefined => undefined),
        ]);
        // Discord would close the Gateway connection over this; here it can be said what to change. Only chat reads
        // what people write.
        if (
          hasCapability(connection, MESSAGING_CAPABILITY) &&
          !bot.readsMessages
        )
          throw new Error(
            'DISCORD_INTENT_MISSING: Turn on the Message Content intent for this bot.',
          );
        return { identity: { ...bot, ...(servers ? { servers } : {}) } };
      },
      start: async (connection: OpenConnection) => {
        // With chat switched off there is nothing to listen for: the Gateway connection stays closed.
        if (!hasCapability(connection, MESSAGING_CAPABILITY)) return;
        await this.channel(connection.id).connect();
      },
      stop: (connectionId: string) => {
        this.made.get(connectionId)?.disconnect();
        return Promise.resolve();
      },
    };
  }
}
