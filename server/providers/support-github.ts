import { randomBytes } from 'node:crypto';

import {
  connectionsToken,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  githubToken,
  type GithubGateway,
  type GithubGatewayOptions,
  type GithubService,
} from '@nocobase/app-plugin-github/server';
import {
  issueTrackingToken,
  type IssueTrackingService,
} from '@nocobase/app-plugin-issue-tracking/server';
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
import {
  agentReposOf,
  type AgentRepo,
  GithubAgentReader,
  type GithubAgentSource,
} from './support-github/agent-reader.js';
import {
  DEMO_GITHUB_REPO,
  DEMO_GITHUB_TOKEN,
  DemoGithubGateway,
} from './support-github/demo-gateway.js';
import type { ImLogger } from './support-im/values.js';

// Support's GitHub: the plugin `@nocobase/app-plugin-github` holds the connection, the webhook's checks and GitHub's
// API; support says which connection is its own, where new issues go, which repositories the agents may read, when
// GitHub last called in, and that the demo's token never reaches GitHub.

export const GITHUB_PLATFORM = 'github';
/** What `supportGithubApps` sealed the token and the webhook's secret for, bound to its row id `github`. */
export const GITHUB_LEGACY_PURPOSE = 'support-github-credentials';

/** A new webhook secret, made when support's connection is first saved, for the person to paste into GitHub. */
export const newWebhookSecret = (): string => randomBytes(32).toString('hex');

/** Support's GitHub connection: tasks' issues and the agents' reading. */
export class SupportGithub extends SupportTracker implements GithubAgentSource {
  constructor(
    database: DatabaseManager,
    private readonly github: () => GithubService,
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
        platform: GITHUB_PLATFORM,
        title: 'GitHub',
        table: 'supportGithubConnections',
        // Sealed by `supportGithubApps`, moved by `202612011000_move_support_github_to_connections`.
        legacySecrets: {
          token: 'legacyToken',
          webhookSecret: 'legacyWebhookSecret',
        },
        legacyPurpose: GITHUB_LEGACY_PURPOSE,
        legacyAad: ['github'],
        rowDefaults: {
          defaultRepo: null,
          agentRepos: null,
          lastWebhookAt: null,
        },
      },
      issueTracking,
    );
  }

  /** The address GitHub's pages are at, as configured. */
  get webUrl(): string {
    return this.github().webUrl;
  }

  async isDemo(): Promise<boolean> {
    return (await this.open())?.secrets.token === DEMO_GITHUB_TOKEN;
  }

  protected demoConnection(): DemoTrackerConnection {
    return {
      settings: {},
      secrets: { token: DEMO_GITHUB_TOKEN, webhookSecret: newWebhookSecret() },
      // The agents may read the made-up repository, which the demo's gateway answers.
      row: {
        defaultRepo: DEMO_GITHUB_REPO,
        agentRepos: JSON.stringify([
          { fullName: DEMO_GITHUB_REPO, contents: true },
        ]),
      },
    };
  }

  /** The repositories the agents may read, as saved. */
  async agentRepos(): Promise<AgentRepo[]> {
    return agentReposOf(await this.row());
  }

  async agentSource(): Promise<
    { readonly repos: AgentRepo[]; readonly version: string } | undefined
  > {
    const record = await this.record();
    if (!record?.enabled) return undefined;
    const row = await this.row();
    return {
      repos: agentReposOf(row),
      // A saved connection or list asks afresh.
      version: `${record.updatedAt.toISOString()}|${String(row?.updatedAt)}`,
    };
  }

  agentGateway(
    beforeRequest: NonNullable<GithubGatewayOptions['beforeRequest']>,
  ): Promise<GithubGateway> {
    return this.github().client(this.connectionId, { beforeRequest });
  }

  private reader?: GithubAgentReader;

  /** What the agents read on GitHub, one per process so that its answers are shared (`agent-reader.ts`). */
  agentReader(): GithubAgentReader {
    this.reader ??= new GithubAgentReader(this, this.database, this.logger);
    return this.reader;
  }

  /** The number a new issue in the made-up repository takes: after every one the demo's tasks follow. */
  async nextDemoNumber(connection: DatabaseConnection): Promise<number> {
    const rows = await connection.query
      .selectFrom('issueLinks')
      .select('key')
      .where('platform', '=', GITHUB_PLATFORM)
      .where('key', 'like', `${DEMO_GITHUB_REPO}#%`)
      .execute();
    const numbers = rows.map((row) =>
      Number(String(row.key).split('#')[1] ?? 0),
    );
    return Math.max(4830, ...numbers) + 1;
  }
}

export const supportGithubToken =
  createServiceToken<SupportGithub>('app/support-github');

/** Support's part in GitHub: its own connection, and what the plugin asks of the business. */
export default class SupportGithubProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-github';

  override register(): void {
    const { container } = this.app;
    container.singleton(
      supportGithubToken,
      () =>
        new SupportGithub(
          container.resolve(databaseManagerToken),
          () => container.resolve(githubToken),
          () => container.resolve(connectionsToken),
          container.resolve(secretsServiceToken),
          container.resolve(loggingToken).getLogger('support-github'),
          () => container.resolve(issueTrackingToken),
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    const database = container.resolve(databaseManagerToken);
    // So `secrets rotate` reseals a secret waiting to be moved into its connection along with everything else.
    const legacy = container.resolve(supportGithubToken).legacyStore();
    if (legacy) container.resolve(secretsServiceToken).registerStore(legacy);
    container.resolve(githubToken).use({
      // The demo's connection plays GitHub without reaching it; its numbering reads through the caller's transaction.
      gateway: (input) =>
        input.token === DEMO_GITHUB_TOKEN
          ? new DemoGithubGateway(
              () =>
                container
                  .resolve(supportGithubToken)
                  .nextDemoNumber(input.transaction ?? database.connection()),
              input.options ?? {},
            )
          : undefined,
      delivery: (connectionId) =>
        container.resolve(supportGithubToken).markDelivery(connectionId),
    });
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    await this.app.container.resolve(supportGithubToken).reconcile();
  }
}
