import {
  connectionsToken,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  issueTrackingToken,
  type IssueTrackingService,
} from '@nocobase/app-plugin-issue-tracking/server';
import { linearToken } from '@nocobase/app-plugin-linear/server';
import type { Application } from '@nocobase/app-server/application';
import { loggingToken } from '@nocobase/app-server/logging';
import {
  secretsServiceToken,
  type SecretsService,
} from '@nocobase/app-server/secrets';
import {
  databaseManagerToken,
  type DatabaseConnection,
  type DatabaseManager,
} from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
} from '@nocobase/service-provider';

import {
  SupportTracker,
  type DemoTrackerConnection,
} from './support-external/tracker.js';
import type { ImLogger } from './support-im/values.js';
import {
  DEMO_LINEAR_TEAM,
  DEMO_LINEAR_TOKEN,
  DemoLinearGateway,
} from './support-linear/demo-gateway.js';

// Support's Linear: the plugin `@nocobase/app-plugin-linear` holds the connection, the webhook's checks and Linear's
// API; support says which connection is its own, where new issues go, when Linear last called in, and that the demo's
// key never reaches Linear.

export const LINEAR_PLATFORM = 'linear';

/** Support's Linear connection. */
export class SupportLinear extends SupportTracker {
  constructor(
    database: DatabaseManager,
    connections: () => ConnectionsService,
    secrets: SecretsService,
    logger: ImLogger,
    issueTracking: () => IssueTrackingService,
  ) {
    super(
      database,
      connections,
      secrets,
      logger,
      {
        platform: LINEAR_PLATFORM,
        title: 'Linear',
        table: 'supportLinearConnections',
        // Sealed by `supportLinearApps`, moved by `202612011100_move_support_linear_to_connections`.
        legacySecrets: {
          token: 'legacyToken',
          webhookSecret: 'legacyWebhookSecret',
        },
        legacyPurpose: 'support-linear-credentials',
        legacyAad: ['linear'],
        rowDefaults: { defaultRepo: null, lastWebhookAt: null },
      },
      issueTracking,
    );
  }

  async isDemo(): Promise<boolean> {
    return (await this.open())?.secrets.token === DEMO_LINEAR_TOKEN;
  }

  protected demoConnection(): DemoTrackerConnection {
    return {
      settings: {},
      secrets: { token: DEMO_LINEAR_TOKEN },
      row: { defaultRepo: DEMO_LINEAR_TEAM },
    };
  }

  /** The number a new issue in the made-up team takes: after every one the demo's tasks follow. */
  async nextDemoNumber(connection: DatabaseConnection): Promise<number> {
    const prefix = `${DEMO_LINEAR_TEAM.toLowerCase()}-`;
    const rows = await connection.query
      .selectFrom('issueLinks')
      .select('key')
      .where('platform', '=', LINEAR_PLATFORM)
      .where('key', 'like', `${prefix}%`)
      .execute();
    const numbers = rows.map((row) =>
      Number(String(row.key).slice(prefix.length) || 0),
    );
    return Math.max(140, ...numbers) + 1;
  }
}

export const supportLinearToken =
  createServiceToken<SupportLinear>('app/support-linear');

/** Support's part in Linear: its own connection, and what the plugin asks of the business. */
export default class SupportLinearProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-linear';

  override register(): void {
    const { container } = this.app;
    container.singleton(
      supportLinearToken,
      () =>
        new SupportLinear(
          container.resolve(databaseManagerToken),
          () => container.resolve(connectionsToken),
          container.resolve(secretsServiceToken),
          container.resolve(loggingToken).getLogger('support-linear'),
          () => container.resolve(issueTrackingToken),
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    const database = container.resolve(databaseManagerToken);
    const legacy = container.resolve(supportLinearToken).legacyStore();
    if (legacy) container.resolve(secretsServiceToken).registerStore(legacy);
    container.resolve(linearToken).use({
      // The demo's connection plays Linear without reaching it; its numbering reads through the caller's transaction.
      gateway: (input) =>
        input.token === DEMO_LINEAR_TOKEN
          ? new DemoLinearGateway(() =>
              container
                .resolve(supportLinearToken)
                .nextDemoNumber(input.transaction ?? database.connection()),
            )
          : undefined,
      delivery: (connectionId) =>
        container.resolve(supportLinearToken).markDelivery(connectionId),
    });
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    await this.app.container.resolve(supportLinearToken).reconcile();
  }
}
