import {
  connectionsToken,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  teamsToken,
  type TeamsChannel,
  type TeamsService,
} from '@nocobase/app-plugin-teams/server';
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

import { SupportChannelConnection } from '../support/channel-connection.js';
import { imReply, scriptLanguage } from '../support/im-auto-replies.js';
import { toDate } from '../support/ticket-rows.js';
import { fetchChatFiles, replyFiles } from './support-im/files.js';
import type { ImLogger } from './support-im/values.js';

// Support's Teams: the plugin `@nocobase/app-plugin-teams` holds the connection, the webhook's checks and the channel;
// support says which connection is its own, which account its tickets are created by, what is said when files could
// not be sent, which files may be kept, and when Microsoft last reached the messaging endpoint.

/** Support's Teams connection and its messaging channel. */
export class SupportTeams extends SupportChannelConnection {
  constructor(
    database: DatabaseManager,
    private readonly teams: () => TeamsService,
    connections: () => ConnectionsService,
    secrets: SecretsService,
    logger: ImLogger,
  ) {
    super(database, connections, secrets, logger, {
      platform: 'teams',
      table: 'supportTeamsConnections',
      // Sealed by `supportTeamsApps`, moved by `202612010600_move_support_teams_to_connections`.
      legacySecrets: { appSecret: 'legacyAppSecret' },
    });
  }

  /** The messaging channel of support's connection. */
  channel(): TeamsChannel {
    return this.teams().channel(this.connectionId);
  }

  /** When Microsoft last reached the messaging endpoint with a signed activity. */
  async lastActivityAt(): Promise<Date | null> {
    const row = await this.database
      .connection()
      .query.selectFrom(this.spec.table)
      .select('lastActivityAt')
      .where('id', '=', this.connectionId)
      .executeTakeFirst();
    return toDate(row?.lastActivityAt) ?? null;
  }

  async markActivity(connectionId: string): Promise<void> {
    if (connectionId !== this.connectionId) return;
    await this.database
      .connection()
      .query.updateTable(this.spec.table)
      .set({ lastActivityAt: new Date() })
      .where('id', '=', connectionId)
      .execute();
  }
}

export const supportTeamsToken =
  createServiceToken<SupportTeams>('app/support-teams');

/** Support's part in Teams: its own connection, and what the plugin asks of the business. */
export default class SupportTeamsProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-teams';

  override register(): void {
    const { container } = this.app;
    container.singleton(
      supportTeamsToken,
      () =>
        new SupportTeams(
          container.resolve(databaseManagerToken),
          () => container.resolve(teamsToken),
          () => container.resolve(connectionsToken),
          container.resolve(secretsServiceToken),
          container.resolve(loggingToken).getLogger('support-teams'),
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    const database = container.resolve(databaseManagerToken);
    const root = () => database.connection();
    // So `secrets rotate` reseals a secret waiting to be moved into its connection along with everything else.
    const legacy = container.resolve(supportTeamsToken).legacyStore();
    if (legacy) container.resolve(secretsServiceToken).registerStore(legacy);
    container.resolve(teamsToken).use({
      // Kept on a chat for its column; what the bot says goes in the customer's language instead.
      chatLocale: () => 'zh-CN',
      outboundFiles: (payload) => replyFiles(root(), payload),
      filesNotSent: ({ text, count }) =>
        imReply(root(), 'teams', 'filesNotSent', scriptLanguage(text), {
          count,
        }),
      inboundFiles: (refs, download) => fetchChatFiles(root(), refs, download),
      activity: (connectionId) =>
        container.resolve(supportTeamsToken).markActivity(connectionId),
    });
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const support = this.app.container.resolve(supportTeamsToken);
    await support.reconcile();
    // Added to the messaging service now, so what waits for it is drained whether it is connected or not.
    support.channel();
  }
}
