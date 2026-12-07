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

import { FEISHU_PLATFORM, FeishuChannel } from '../channel.js';
import {
  FEISHU_DOMAINS,
  FeishuGateway,
  type FeishuDomain,
} from '../gateway.js';
import type {
  FeishuBotIdentity,
  FeishuBusiness,
  FeishuGatewayInput,
  FeishuService,
} from '../tokens.js';

export interface FeishuServiceOptions {
  /** Opens the long connection for each enabled connection; off on a process that should not receive events. */
  readonly longConnection: boolean;
  /** Where the Feishu API is, in place of the connection's domain: for tests. */
  readonly baseUrl?: string;
}

export interface FeishuServiceDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly messaging: () => MessagingService;
  readonly logger: MessagingLogger;
  readonly options: FeishuServiceOptions;
  readonly notes: (locale: string) => Promise<{
    readonly attachment: string;
    nonText(type: string): string;
  }>;
}

/** The non-secret settings of a Feishu connection: the app's id and which of Feishu or Lark it is on. */
export const feishuSettingsSchema: z.ZodType<Record<string, unknown>> =
  z.strictObject({
    appId: z.string().trim().min(1).max(255),
    domain: z
      .enum(Object.keys(FEISHU_DOMAINS) as [FeishuDomain, ...FeishuDomain[]])
      .default('feishu'),
  });

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';

export class DefaultFeishuService implements FeishuService {
  private readonly made = new Map<string, FeishuChannel>();
  private hooks: FeishuBusiness = {};

  constructor(private readonly deps: FeishuServiceDeps) {}

  get business(): FeishuBusiness {
    return this.hooks;
  }

  use(business: FeishuBusiness): void {
    this.hooks = { ...this.hooks, ...business };
  }

  gatewayFor(input: FeishuGatewayInput): FeishuGateway {
    return (
      this.hooks.gateway?.(input) ??
      new FeishuGateway(
        {
          appId: input.appId,
          appSecret: input.appSecret,
          domain: input.domain,
        },
        this.deps.options.baseUrl,
      )
    );
  }

  inspect(
    credentials: {
      readonly appId: string;
      readonly appSecret: string;
      readonly domain: FeishuDomain;
    },
    options: { readonly name?: string | null } = {},
  ): Promise<FeishuBotIdentity> {
    return this.gatewayFor({
      connectionId: null,
      ...credentials,
      name: options.name ?? null,
    }).bot();
  }

  channel(connectionId: string): FeishuChannel {
    let channel = this.made.get(connectionId);
    if (!channel) {
      channel = new FeishuChannel(connectionId, {
        database: this.deps.database,
        connections: this.deps.connections,
        logger: this.deps.logger,
        options: { longConnection: this.deps.options.longConnection },
        business: () => this.hooks,
        gatewayFor: (input) => this.gatewayFor(input),
        notes: this.deps.notes,
      });
      this.made.set(connectionId, channel);
      this.deps.messaging().addChannel(channel);
    }
    return channel;
  }

  channels(): readonly FeishuChannel[] {
    return [...this.made.values()];
  }

  async client(connectionId: string): Promise<FeishuGateway> {
    const connection = await this.deps.connections().open(connectionId);
    if (connection?.platform !== FEISHU_PLATFORM)
      throw new Error(`No Feishu connection ${connectionId}.`);
    return this.gatewayOf(connection);
  }

  private gatewayOf(connection: OpenConnection): FeishuGateway {
    const appSecret = connection.secrets.appSecret;
    if (!appSecret)
      throw new Error(`Feishu connection ${connection.id} has no app secret.`);
    return this.gatewayFor({
      connectionId: connection.id,
      appId: str(connection.settings.appId),
      appSecret,
      domain: (str(connection.settings.domain) || 'feishu') as FeishuDomain,
      name: str(connection.identity?.name) || connection.name,
    });
  }

  /** Every channel's long connection closed, as on shutdown. */
  disconnectAll(): void {
    for (const channel of this.made.values()) channel.disconnect();
  }

  /** The `feishu` connection platform. */
  platform(): ConnectionPlatform {
    return {
      id: FEISHU_PLATFORM,
      // Two-way chat is the one thing a connection does; switched off, nothing is received or sent.
      capabilities: [{ id: MESSAGING_CAPABILITY }],
      secretFields: ['appSecret'],
      settingsSchema: feishuSettingsSchema,
      test: async (connection: OpenConnection) => {
        if (!connection.secrets.appSecret)
          throw new Error('APP_SECRET_MISSING: Enter the app secret.');
        const gateway = this.gatewayOf(connection);
        const bot = await gateway.bot();
        // Where the bot has been added, so its settings page shows whether adding it worked. Not knowing does not fail
        // the test, such as for an app without the permission to list groups: the credentials work.
        const groups = await gateway.groups().catch((): undefined => undefined);
        return {
          identity: {
            userId: bot.openId,
            name: bot.name,
            ...(groups ? { groups } : {}),
          },
        };
      },
      start: async (connection: OpenConnection) => {
        // With chat switched off there is nothing to listen for: the long connection stays closed.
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
