import {
  connectionsToken,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  discordToken,
  type DiscordChannel,
  type DiscordService,
} from '@nocobase/app-plugin-discord/server';
import type { Application } from '@nocobase/app-server/application';
import { loggingToken } from '@nocobase/app-server/logging';
import {
  secretsServiceToken,
  type SecretsService,
} from '@nocobase/app-server/secrets';
import { databaseManagerToken, type DatabaseManager } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
} from '@nocobase/service-provider';

import {
  SUPPORT_CHANNEL_CONNECTIONS,
  SupportChannelConnection,
} from '../support/channel-connection.js';
import { imReply, scriptLanguage } from '../support/im-auto-replies.js';
import { fetchChatFiles, replyFiles } from './support-im/files.js';
import type { ImLogger } from './support-im/values.js';
import {
  DEMO_DISCORD_STAFF_ROLE_ID,
  DEMO_DISCORD_TOKEN,
  DemoDiscordGateway,
} from './support-discord/demo-gateway.js';

// Support's Discord: the plugin `@nocobase/app-plugin-discord` holds the connection, the Gateway and the channel; support
// says which connection is its own, which account its tickets are created by, what is said when files could not be
// sent, which files may be kept, and that the demo's token never reaches Discord.

/** Support's Discord connection and its messaging channel. */
export class SupportDiscord extends SupportChannelConnection {
  constructor(
    database: DatabaseManager,
    private readonly discord: () => DiscordService,
    connections: () => ConnectionsService,
    secrets: SecretsService,
    logger: ImLogger,
  ) {
    super(database, connections, secrets, logger, {
      platform: 'discord',
      table: SUPPORT_CHANNEL_CONNECTIONS.discord,
      // Sealed by `supportDiscordApps`, moved by `202612010300_move_support_discord_to_connections`.
      legacySecrets: { botToken: 'legacyBotToken' },
    });
  }

  /** The messaging channel of support's connection. */
  channel(): DiscordChannel {
    return this.discord().channel(this.connectionId);
  }

  /** Whether the saved connection is the demo's, whose gateway never reaches Discord. */
  async isDemo(): Promise<boolean> {
    return (await this.open())?.secrets.botToken === DEMO_DISCORD_TOKEN;
  }

  /**
   * The demo's connection, made only while support's Discord is not connected: the demo's token, which the gateway
   * hook answers with `DemoDiscordGateway`, and the demo's staff role. Answers its id, or null when there was one.
   */
  async createDemoConnection(input: {
    readonly serviceUserId: string;
    readonly botName: string;
  }): Promise<string | null> {
    if (!this.canSeal || (await this.record())) return null;
    const id = this.connectionId;
    await this.setServiceUserId(input.serviceUserId);
    await this.connections().create({
      id,
      platform: 'discord',
      name: input.botName,
      enabled: true,
      settings: { staffRoleIds: [DEMO_DISCORD_STAFF_ROLE_ID] },
      secrets: { botToken: DEMO_DISCORD_TOKEN },
    });
    // Its bot, as the demo's gateway says, without asking Discord.
    await this.connections().test(id);
    return id;
  }
}

export const supportDiscordToken = createServiceToken<SupportDiscord>(
  'app/support-discord',
);

/** Support's part in Discord: its own connection, and what the plugin asks of the business. */
export default class SupportDiscordProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-discord';

  override register(): void {
    const { container } = this.app;
    container.singleton(
      supportDiscordToken,
      () =>
        new SupportDiscord(
          container.resolve(databaseManagerToken),
          () => container.resolve(discordToken),
          () => container.resolve(connectionsToken),
          container.resolve(secretsServiceToken),
          container.resolve(loggingToken).getLogger('support-discord'),
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    const database = container.resolve(databaseManagerToken);
    const root = () => database.connection();
    // So `secrets rotate` reseals a token waiting to be moved into its connection along with everything else.
    const legacy = container.resolve(supportDiscordToken).legacyStore();
    if (legacy) container.resolve(secretsServiceToken).registerStore(legacy);
    container.resolve(discordToken).use({
      // Kept on a chat for its column; what the bot says goes in the customer's language instead.
      chatLocale: () => 'zh-CN',
      gateway: ({ botToken, name }) =>
        botToken === DEMO_DISCORD_TOKEN
          ? new DemoDiscordGateway(name ?? 'NocoBase Support')
          : undefined,
      outboundFiles: (payload) => replyFiles(root(), payload),
      filesNotSent: ({ text, count }) =>
        imReply(root(), 'discord', 'filesNotSent', scriptLanguage(text), {
          count,
        }),
      inboundFiles: (refs, download) => fetchChatFiles(root(), refs, download),
    });
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const support = this.app.container.resolve(supportDiscordToken);
    await support.reconcile();
    // Added to the messaging service now, so what waits for it is drained whether it is connected or not.
    support.channel();
  }
}
