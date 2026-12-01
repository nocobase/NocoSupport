import { randomBytes } from 'node:crypto';

import {
  connectionsToken,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  issueTrackingToken,
  type IssueTrackingService,
} from '@nocobase/app-plugin-issue-tracking/server';
import {
  jiraToken,
  parseJiraCredential,
} from '@nocobase/app-plugin-jira/server';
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
  DEMO_JIRA_LOGIN,
  DEMO_JIRA_PROJECT,
  DEMO_JIRA_SITE,
  DEMO_JIRA_TOKEN,
  DemoJiraGateway,
} from './support-jira/demo-gateway.js';

// Support's Jira: the plugin `@nocobase/app-plugin-jira` holds the connection, the webhook's checks and Jira's API;
// support says which connection is its own, where new issues go, when Jira last called in, and that the demo's
// credential never reaches Jira.

export const JIRA_PLATFORM = 'jira';

/** A new webhook secret, made when support's connection is first saved, for the person to paste into Jira. */
export const newWebhookSecret = (): string => randomBytes(32).toString('hex');

/** Support's Jira connection. */
export class SupportJira extends SupportTracker {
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
        platform: JIRA_PLATFORM,
        title: 'Jira',
        table: 'supportJiraConnections',
        // Sealed by `supportJiraApps`, moved by `202612011200_move_support_jira_to_connections`: the site, the email
        // and the API token as one credential, which becomes the connection's settings and token.
        legacySecrets: {
          credential: 'legacyToken',
          webhookSecret: 'legacyWebhookSecret',
        },
        legacyPurpose: 'support-jira-credentials',
        legacyAad: ['jira'],
        reseal: (opened) => {
          const credential = parseJiraCredential(opened.credential ?? '');
          return {
            secrets: {
              // The demo's credential was a placeholder rather than the three parts: it stays the token.
              ...(credential
                ? { token: credential.token }
                : opened.credential
                  ? { token: opened.credential }
                  : {}),
              ...(opened.webhookSecret
                ? { webhookSecret: opened.webhookSecret }
                : {}),
            },
            ...(credential
              ? {
                  settings: {
                    site: credential.site,
                    email: credential.email,
                  },
                }
              : {}),
          };
        },
        rowDefaults: { defaultRepo: null, lastWebhookAt: null },
      },
      issueTracking,
    );
  }

  async isDemo(): Promise<boolean> {
    return (await this.open())?.secrets.token === DEMO_JIRA_TOKEN;
  }

  protected demoConnection(): DemoTrackerConnection {
    return {
      settings: { site: DEMO_JIRA_SITE, email: DEMO_JIRA_LOGIN },
      secrets: { token: DEMO_JIRA_TOKEN, webhookSecret: newWebhookSecret() },
      row: { defaultRepo: DEMO_JIRA_PROJECT },
    };
  }

  /** The number a new issue in the made-up project takes: after every one the demo's tasks follow. */
  async nextDemoNumber(connection: DatabaseConnection): Promise<number> {
    const prefix = `${DEMO_JIRA_PROJECT.toLowerCase()}-`;
    const rows = await connection.query
      .selectFrom('issueLinks')
      .select('key')
      .where('platform', '=', JIRA_PLATFORM)
      .where('key', 'like', `${prefix}%`)
      .execute();
    const numbers = rows.map((row) =>
      Number(String(row.key).slice(prefix.length) || 0),
    );
    return Math.max(310, ...numbers) + 1;
  }
}

export const supportJiraToken =
  createServiceToken<SupportJira>('app/support-jira');

/** Support's part in Jira: its own connection, and what the plugin asks of the business. */
export default class SupportJiraProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-jira';

  override register(): void {
    const { container } = this.app;
    container.singleton(
      supportJiraToken,
      () =>
        new SupportJira(
          container.resolve(databaseManagerToken),
          () => container.resolve(connectionsToken),
          container.resolve(secretsServiceToken),
          container.resolve(loggingToken).getLogger('support-jira'),
          () => container.resolve(issueTrackingToken),
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    const database = container.resolve(databaseManagerToken);
    const legacy = container.resolve(supportJiraToken).legacyStore();
    if (legacy) container.resolve(secretsServiceToken).registerStore(legacy);
    container.resolve(jiraToken).use({
      // The demo's connection plays Jira without reaching it; its numbering reads through the caller's transaction.
      gateway: (input) =>
        input.credential.token === DEMO_JIRA_TOKEN
          ? new DemoJiraGateway(() =>
              container
                .resolve(supportJiraToken)
                .nextDemoNumber(input.transaction ?? database.connection()),
            )
          : undefined,
      delivery: (connectionId) =>
        container.resolve(supportJiraToken).markDelivery(connectionId),
    });
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    await this.app.container.resolve(supportJiraToken).reconcile();
  }
}
