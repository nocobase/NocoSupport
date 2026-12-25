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

import { SLACK_PLATFORM, SlackChannel } from '../channel.js';
import { NOTIFICATIONS_CAPABILITY } from '../constants.js';
import {
  SlackApiError,
  SlackGateway,
  type SlackBotIdentity,
  type SlackChannelSummary,
} from '../gateway.js';
import type {
  SlackBusiness,
  SlackGatewayInput,
  SlackService,
} from '../tokens.js';

export interface SlackServiceOptions {
  /** Opens the Socket Mode connection for each enabled connection; off on a process that should not receive events. */
  readonly socketMode: boolean;
  /** Where the Slack API is, in place of Slack's own: for tests. */
  readonly apiUrl?: string;
}

export interface SlackServiceDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly messaging: () => MessagingService;
  readonly logger: MessagingLogger;
  readonly options: SlackServiceOptions;
  readonly attachmentNote: (locale: string) => Promise<string>;
}

/** The non-secret settings of a Slack connection: none, everything else is found by its test. */
export const slackSettingsSchema: z.ZodType<Record<string, unknown>> =
  z.strictObject({});

/** How long the channels a bot may post in are kept. */
const POSTABLE_TTL_MS = 60_000;

export class DefaultSlackService implements SlackService {
  private readonly made = new Map<string, SlackChannel>();
  private hooks: SlackBusiness = {};

  constructor(private readonly deps: SlackServiceDeps) {}

  get business(): SlackBusiness {
    return this.hooks;
  }

  use(business: SlackBusiness): void {
    this.hooks = { ...this.hooks, ...business };
  }

  gatewayFor(input: SlackGatewayInput): SlackGateway {
    return (
      this.hooks.gateway?.(input) ??
      new SlackGateway(
        { botToken: input.botToken, appToken: input.appToken },
        this.deps.options.apiUrl,
      )
    );
  }

  async inspect(
    tokens: { readonly botToken: string; readonly appToken: string },
    options: {
      readonly name?: string | null;
      readonly teamName?: string | null;
    } = {},
  ): Promise<SlackBotIdentity> {
    const gateway = this.gatewayFor({
      connectionId: null,
      ...tokens,
      name: options.name ?? null,
      teamName: options.teamName ?? null,
    });
    const refused =
      (field: 'botToken' | 'appToken') =>
      (error: unknown): never => {
        if (error instanceof SlackApiError)
          throw new SlackApiError(error.code, error.message, field);
        throw error;
      };
    const bot = await gateway.bot().catch(refused('botToken'));
    await gateway.checkAppToken().catch(refused('appToken'));
    return bot;
  }

  channel(connectionId: string): SlackChannel {
    let channel = this.made.get(connectionId);
    if (!channel) {
      channel = new SlackChannel(connectionId, {
        database: this.deps.database,
        connections: this.deps.connections,
        logger: this.deps.logger,
        options: { socketMode: this.deps.options.socketMode },
        business: () => this.hooks,
        gatewayFor: (input) => this.gatewayFor(input),
        attachmentNote: this.deps.attachmentNote,
      });
      this.made.set(connectionId, channel);
      this.deps.messaging().addChannel(channel);
    }
    return channel;
  }

  channels(): readonly SlackChannel[] {
    return [...this.made.values()];
  }

  async client(connectionId: string): Promise<SlackGateway> {
    const connection = await this.deps.connections().open(connectionId);
    if (connection?.platform !== SLACK_PLATFORM)
      throw new Error(`No Slack connection ${connectionId}.`);
    const { botToken, appToken } = connection.secrets;
    if (!botToken || !appToken)
      throw new Error(`Slack connection ${connectionId} has no tokens.`);
    return this.gatewayFor({
      connectionId,
      botToken,
      appToken,
      name:
        typeof connection.identity?.name === 'string'
          ? connection.identity.name
          : connection.name,
      teamName:
        typeof connection.identity?.teamName === 'string'
          ? connection.identity.teamName
          : null,
    });
  }

  /**
   * The channels a connection's bot is a member of, where its notifications can go. Read once a minute at most for a
   * connection as it is saved, since a settings page and its dialog ask together. Throws `SlackApiError`:
   * `CONNECTION_NOT_FOUND`, `NOTIFICATIONS_OFF`, `BOT_TOKEN_MISSING`, or Slack's own code.
   */
  async postableChannels(
    connectionId: string,
  ): Promise<readonly SlackChannelSummary[]> {
    const connection = await this.deps.connections().open(connectionId);
    if (connection?.platform !== SLACK_PLATFORM)
      throw new SlackApiError(
        'CONNECTION_NOT_FOUND',
        `No Slack connection ${connectionId}.`,
      );
    if (!hasCapability(connection, NOTIFICATIONS_CAPABILITY))
      throw new SlackApiError(
        'NOTIFICATIONS_OFF',
        'Switch on notifications for this Slack connection first.',
      );
    const { botToken, appToken } = connection.secrets;
    if (!botToken || !appToken)
      throw new SlackApiError(
        'BOT_TOKEN_MISSING',
        `Slack connection ${connectionId} has no tokens.`,
      );
    const key = `${connectionId}:${String(connection.updatedAt)}`;
    const kept = this.postable.get(connectionId);
    if (kept?.key === key && kept.until > Date.now()) return kept.channels;
    const pending = this.gatewayFor({
      connectionId,
      botToken,
      appToken,
      name: null,
      teamName: null,
    }).channels();
    this.postable.set(connectionId, {
      key,
      until: Date.now() + POSTABLE_TTL_MS,
      channels: pending,
    });
    // A failed read is not kept.
    pending.catch(() => {
      if (this.postable.get(connectionId)?.channels === pending)
        this.postable.delete(connectionId);
    });
    return pending;
  }

  /** Each connection's postable channels as last read, while they are fresh. */
  private readonly postable = new Map<
    string,
    {
      readonly key: string;
      readonly until: number;
      readonly channels: Promise<readonly SlackChannelSummary[]>;
    }
  >();

  /** Lets go of a deleted connection's channel: closed, and no longer asked for what waits. */
  removeChannel(connectionId: string): void {
    this.made.get(connectionId)?.disconnect();
    this.made.delete(connectionId);
    this.postable.delete(connectionId);
    this.deps.messaging().removeChannel?.(SLACK_PLATFORM, connectionId);
  }

  /** Every channel's Socket Mode connection closed, as on shutdown. */
  disconnectAll(): void {
    for (const channel of this.made.values()) channel.disconnect();
  }

  /** The `slack` connection platform. */
  platform(): ConnectionPlatform {
    return {
      id: SLACK_PLATFORM,
      // Two-way chat, and posting notifications in the channels the bot is a member of. Both are on for a new
      // connection: nothing posts until a business names the connection as a target.
      capabilities: [
        { id: MESSAGING_CAPABILITY },
        { id: NOTIFICATIONS_CAPABILITY },
      ],
      secretFields: ['botToken', 'appToken'],
      settingsSchema: slackSettingsSchema,
      test: async (connection: OpenConnection) => {
        const { botToken, appToken } = connection.secrets;
        if (!botToken)
          throw new Error('BOT_TOKEN_MISSING: Enter the bot token.');
        if (!appToken)
          throw new Error('APP_TOKEN_MISSING: Enter the app-level token.');
        const identity = connection.identity ?? {};
        const known = {
          name:
            typeof identity.name === 'string' ? identity.name : connection.name,
          teamName:
            typeof identity.teamName === 'string' ? identity.teamName : null,
        };
        const bot = await this.inspect({ botToken, appToken }, known);
        // Where the bot has been invited, so its settings page shows whether the invite worked. Not knowing does not
        // fail the test: the tokens work.
        const channels = await this.gatewayFor({
          connectionId: connection.id,
          botToken,
          appToken,
          ...known,
        })
          .channels()
          .catch((): undefined => undefined);
        return { identity: { ...bot, ...(channels ? { channels } : {}) } };
      },
      start: async (connection: OpenConnection) => {
        // With chat switched off there is nothing to listen for: the Socket Mode connection stays closed.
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
