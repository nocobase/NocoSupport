import {
  connectionsToken,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  issueTrackingToken,
  type IssueTrackingService,
} from '@nocobase/app-plugin-issue-tracking/server';
import {
  parseStudioCredential,
  studioToken,
} from '@nocobase/app-plugin-nocobase-studio/server';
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
  DEMO_STUDIO_PREFIX,
  DEMO_STUDIO_PROJECT,
  DEMO_STUDIO_SERVER,
  DEMO_STUDIO_TOKEN,
  DemoStudioGateway,
} from './support-studio/demo-gateway.js';

// Support's NocoBase Studio: the plugin `@nocobase/app-plugin-nocobase-studio` holds the connection (the server, the
// API key, the default owner) and Studio's API; support says which connection is its own, where new issues go, and that
// the demo's credential never reaches a Studio.

export const STUDIO_PLATFORM = 'studio';

/** Support's NocoBase Studio connection. */
export class SupportStudio extends SupportTracker {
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
        platform: STUDIO_PLATFORM,
        title: 'NocoBase Studio',
        table: 'supportStudioConnections',
        // Sealed by `supportStudioApps`, moved by `202612011300_move_support_studio_to_connections`: the server and the
        // API key as one credential, which becomes the connection's server and token.
        legacySecrets: { credential: 'legacyToken' },
        legacyPurpose: 'support-studio-credentials',
        legacyAad: ['studio'],
        reseal: (opened) => {
          const credential = parseStudioCredential(opened.credential ?? '');
          if (credential)
            return {
              secrets: { token: credential.token },
              settings: { server: credential.server },
            };
          // The demo's credential was a placeholder rather than the two parts: it stays the token.
          const secrets: Record<string, string> = {};
          if (opened.credential) secrets.token = opened.credential;
          return { secrets };
        },
        rowDefaults: { defaultRepo: null },
      },
      issueTracking,
    );
  }

  async isDemo(): Promise<boolean> {
    return (await this.open())?.secrets.token === DEMO_STUDIO_TOKEN;
  }

  protected demoConnection(): DemoTrackerConnection {
    return {
      settings: { server: DEMO_STUDIO_SERVER, defaultOwner: null },
      secrets: { token: DEMO_STUDIO_TOKEN },
      row: { defaultRepo: DEMO_STUDIO_PROJECT },
    };
  }

  /** The number a new issue in the made-up project takes: after every one the demo's tasks follow. */
  async nextDemoNumber(connection: DatabaseConnection): Promise<number> {
    const prefix = `${DEMO_STUDIO_PREFIX.toLowerCase()}-`;
    const rows = await connection.query
      .selectFrom('issueLinks')
      .select('key')
      .where('platform', '=', STUDIO_PLATFORM)
      .where('key', 'like', `${prefix}%`)
      .execute();
    const numbers = rows.map((row) =>
      Number(String(row.key).slice(prefix.length) || 0),
    );
    return Math.max(1380, ...numbers) + 1;
  }
}

export const supportStudioToken =
  createServiceToken<SupportStudio>('app/support-studio');

/** Support's part in NocoBase Studio: its own connection, and what the plugin asks of the business. */
export default class SupportStudioProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-studio';

  override register(): void {
    const { container } = this.app;
    container.singleton(
      supportStudioToken,
      () =>
        new SupportStudio(
          container.resolve(databaseManagerToken),
          () => container.resolve(connectionsToken),
          container.resolve(secretsServiceToken),
          container.resolve(loggingToken).getLogger('support-studio'),
          () => container.resolve(issueTrackingToken),
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    const database = container.resolve(databaseManagerToken);
    const legacy = container.resolve(supportStudioToken).legacyStore();
    if (legacy) container.resolve(secretsServiceToken).registerStore(legacy);
    container.resolve(studioToken).use({
      // The demo's connection plays Studio without reaching one; its numbering reads through the caller's transaction.
      gateway: (input) =>
        input.credential.token === DEMO_STUDIO_TOKEN
          ? new DemoStudioGateway(() =>
              container
                .resolve(supportStudioToken)
                .nextDemoNumber(input.transaction ?? database.connection()),
            )
          : undefined,
    });
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    await this.app.container.resolve(supportStudioToken).reconcile();
  }
}
