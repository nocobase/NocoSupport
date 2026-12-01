import { randomUUID } from 'node:crypto';

import {
  connectionsToken,
  type ConnectionRecord,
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
  createSecretsTableStore,
  secretsServiceToken,
  type SecretsService,
} from '@nocobase/app-server/secrets';
import { databaseManagerToken, type DatabaseManager } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
} from '@nocobase/service-provider';

import {
  LEGACY_DISCORD_AAD,
  LEGACY_DISCORD_PURPOSE,
  SUPPORT_DISCORD_CONNECTIONS,
  supportDiscordRow,
} from '../support/discord-connection.js';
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
export class SupportDiscord {
  private id: string | null = null;

  constructor(
    private readonly database: DatabaseManager,
    private readonly discord: () => DiscordService,
    private readonly connections: () => ConnectionsService,
    private readonly secrets: SecretsService,
    private readonly logger: ImLogger,
  ) {}

  /** The id of support's Discord connection, known once the application has started. */
  get connectionId(): string {
    if (!this.id) throw new Error('Support’s Discord connection is not ready.');
    return this.id;
  }

  /** The messaging channel of support's connection. */
  channel(): DiscordChannel {
    return this.discord().channel(this.connectionId);
  }

  get canSeal(): boolean {
    return this.connections().canSeal;
  }

  /** The connection, when Discord is connected. */
  async record(): Promise<ConnectionRecord | undefined> {
    const record = await this.connections().get(this.connectionId);
    return record?.platform === 'discord' ? record : undefined;
  }

  /** The service account support's Discord tickets are created by; null while disconnected. */
  async serviceUserId(): Promise<string | null> {
    const row = await this.database
      .connection()
      .query.selectFrom(SUPPORT_DISCORD_CONNECTIONS)
      .select('serviceUserId')
      .where('id', '=', this.connectionId)
      .executeTakeFirst();
    return typeof row?.serviceUserId === 'string' ? row.serviceUserId : null;
  }

  async setServiceUserId(serviceUserId: string | null): Promise<void> {
    await this.database
      .connection()
      .query.updateTable(SUPPORT_DISCORD_CONNECTIONS)
      .set({ serviceUserId, updatedAt: new Date() })
      .where('id', '=', this.connectionId)
      .execute();
  }

  /** Whether the saved connection is the demo's, whose gateway never reaches Discord. */
  async isDemo(): Promise<boolean> {
    try {
      const open = await this.connections().open(this.connectionId);
      return open?.secrets.botToken === DEMO_DISCORD_TOKEN;
    } catch {
      return false;
    }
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

  /**
   * Run at every start, and safe to: makes support's row when there is none, and reseals a token kept from
   * `supportDiscordApps` (`202612010300_move_support_discord_to_connections`) into the connection, which a migration
   * cannot do, then clears it. A token that cannot be opened now is kept for the next start.
   */
  async reconcile(): Promise<void> {
    const root = this.database.connection();
    let row = await supportDiscordRow(root);
    if (!row) {
      const now = new Date();
      const id = randomUUID();
      await root.query
        .insertInto(SUPPORT_DISCORD_CONNECTIONS)
        .values({
          id,
          serviceUserId: null,
          legacyBotToken: null,
          createdAt: now,
          updatedAt: now,
        })
        .execute();
      row = await supportDiscordRow(root);
    }
    this.id = String(row!.id);
    const legacy = row!.legacyBotToken;
    if (typeof legacy !== 'string' || !legacy || !this.secrets.ready) return;
    let botToken: string;
    try {
      botToken = this.secrets.open(legacy, {
        purpose: LEGACY_DISCORD_PURPOSE,
        aad: [...LEGACY_DISCORD_AAD],
      });
    } catch (error) {
      this.logger.warn(
        { error: String(error) },
        'The saved Discord token could not be opened; it is tried again at the next start.',
      );
      return;
    }
    if (await this.connections().get(this.id))
      await this.connections().update(this.id, { secrets: { botToken } });
    await root.query
      .updateTable(SUPPORT_DISCORD_CONNECTIONS)
      .set({ legacyBotToken: null, updatedAt: new Date() })
      .where('id', '=', this.id)
      .execute();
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
    container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-discord-legacy',
        table: SUPPORT_DISCORD_CONNECTIONS,
        columns: [
          {
            column: 'legacyBotToken',
            purpose: LEGACY_DISCORD_PURPOSE,
            aad: () => [...LEGACY_DISCORD_AAD],
          },
        ],
        connection: root,
      }),
    );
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
