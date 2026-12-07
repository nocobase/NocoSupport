import type {
  ConnectionPlatform,
  ConnectionsService,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import type {
  MessagingLogger,
  MessagingService,
} from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';
import { z } from 'zod';

import { DISCORD_PLATFORM, DiscordChannel } from '../channel.js';
import { DiscordGateway, type DiscordBotIdentity } from '../gateway.js';
import type {
  DiscordBusiness,
  DiscordGatewayInput,
  DiscordService,
} from '../tokens.js';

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

/** Whom a test of a connection found, kept as its identity. */
export interface DiscordIdentity extends DiscordBotIdentity {
  readonly [key: string]: unknown;
}

export class DefaultDiscordService implements DiscordService {
  private readonly made = new Map<string, DiscordChannel>();
  private hooks: DiscordBusiness = {};

  constructor(private readonly deps: DiscordServiceDeps) {}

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

  /** Every channel's Gateway connection closed, as on shutdown. */
  disconnectAll(): void {
    for (const channel of this.made.values()) channel.disconnect();
  }

  /** The `discord` connection platform. */
  platform(): ConnectionPlatform {
    return {
      id: DISCORD_PLATFORM,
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
        const bot = await gateway.bot();
        // Discord would close the Gateway connection over this; here it can be said what to change.
        if (!bot.readsMessages)
          throw new Error(
            'DISCORD_INTENT_MISSING: Turn on the Message Content intent for this bot.',
          );
        // Where the bot has been added, so its settings page shows whether the invite worked. Not knowing does not fail
        // the test: the token works.
        const servers = await gateway
          .servers()
          .catch((): undefined => undefined);
        return { identity: { ...bot, ...(servers ? { servers } : {}) } };
      },
      start: async (connection: OpenConnection) => {
        await this.channel(connection.id).connect();
      },
      stop: (connectionId: string) => {
        this.made.get(connectionId)?.disconnect();
        return Promise.resolve();
      },
    };
  }
}
