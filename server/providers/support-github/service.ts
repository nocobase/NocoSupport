import { createHmac, timingSafeEqual } from 'node:crypto';

import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import {
  ExternalTaskService,
  type ExternalLogger,
  str,
  writeFollowing as writeFollowingOn,
} from '../support-external/service.js';
import type { ExternalIssue } from '../support-external/types.js';
import {
  GITHUB_NOT_FOUND,
  GithubGateway,
  type GithubGatewayOptions,
  type GithubRef,
  githubLabelOf,
  isGithubRepo,
  issueOf,
  parseGithubRef,
} from './gateway.js';
import { GithubAgentReader } from './agent-reader.js';
import {
  DEMO_GITHUB_LOGIN,
  DEMO_GITHUB_REPO,
  DEMO_GITHUB_TOKEN,
  DemoGithubGateway,
} from './demo-gateway.js';

export { TaskExternalError } from '../support-external/service.js';

type Row = Record<string, unknown>;

export const GITHUB_SECRET_PURPOSE = 'support-github-credentials';
export const GITHUB_APP_ID = 'github';
export const GITHUB_PLATFORM = 'github';

export interface GithubOptions {
  readonly apiUrl?: string;
  readonly webUrl?: string;
}

/** A task of ours becomes this GitHub issue, as at `now` (`writeFollowing` in the shared service). */
export function writeFollowing(
  connection: DatabaseConnection,
  row: Row,
  issue: ExternalIssue,
  now: Date,
  actorId: string,
): Promise<void> {
  return writeFollowingOn(
    connection,
    GITHUB_PLATFORM,
    row,
    issue,
    now,
    actorId,
  );
}

/**
 * Tasks that are GitHub issues or pull requests (`ExternalTaskService`): GitHub's gateway, its links and its webhook,
 * signed with a secret this connection made.
 */
export class SupportGithubService extends ExternalTaskService<GithubRef> {
  constructor(
    database: DatabaseManager,
    secrets: SecretsService,
    runtime: () => LifecycleRuntime,
    private readonly options: GithubOptions,
    logger: ExternalLogger,
  ) {
    super(database, secrets, runtime, logger, {
      platform: GITHUB_PLATFORM,
      appTable: 'supportGithubApps',
      appId: GITHUB_APP_ID,
      secretPurpose: GITHUB_SECRET_PURPOSE,
      notFoundCode: GITHUB_NOT_FOUND,
      demo: {
        token: DEMO_GITHUB_TOKEN,
        login: DEMO_GITHUB_LOGIN,
        container: DEMO_GITHUB_REPO,
      },
    });
  }

  /** `connection`: the transaction the caller is in, which the demo's numbering reads through. */
  override gatewayFor(
    token: string,
    connection?: DatabaseConnection,
  ): GithubGateway {
    // The demo's connection plays GitHub without reaching it.
    if (token === DEMO_GITHUB_TOKEN)
      return new DemoGithubGateway(() =>
        this.nextDemoNumber(connection ?? this.root()),
      );
    return new GithubGateway(token, this.options.apiUrl);
  }

  /** A gateway on the connection's token that calls `beforeRequest` before each request, as the agents' reader counts. */
  agentGateway(
    app: Row,
    beforeRequest: NonNullable<GithubGatewayOptions['beforeRequest']>,
  ): GithubGateway {
    const token = this.open(str(app.token));
    if (token === DEMO_GITHUB_TOKEN)
      return new DemoGithubGateway(() => this.nextDemoNumber(this.root()), {
        beforeRequest,
      });
    return new GithubGateway(token, this.options.apiUrl, { beforeRequest });
  }

  private reader?: GithubAgentReader;

  /** What the agents read on GitHub, one per process so that its answers are shared (`agent-reader.ts`). */
  agentReader(): GithubAgentReader {
    this.reader ??= new GithubAgentReader(this, this.database, this.logger);
    return this.reader;
  }

  /** The address GitHub's pages are at, to tell its links from any other. */
  get webUrl(): string {
    return (this.options.webUrl ?? 'https://github.com').replace(/\/+$/u, '');
  }

  override parseRef(text: string): GithubRef | null {
    return parseGithubRef(text, this.options.webUrl);
  }

  override validContainer(value: string): boolean {
    return isGithubRepo(value);
  }

  override labelOf(url: string, key: string): string {
    return githubLabelOf(url, key).label;
  }

  /** The demo's connection lets the agents read the made-up repository, which the demo gateway answers. */
  protected override demoConnectionValues(): Record<string, unknown> {
    return { agentRepos: [{ fullName: DEMO_GITHUB_REPO, contents: true }] };
  }

  /** The number a new issue in the made-up repository takes: after every one the demo's tasks follow. */
  private async nextDemoNumber(
    connection: DatabaseConnection,
  ): Promise<number> {
    const rows = await connection.query
      .selectFrom('tasks')
      .select('externalKey')
      .where('externalPlatform', '=', GITHUB_PLATFORM)
      .where('externalKey', 'like', `${DEMO_GITHUB_REPO}#%`)
      .execute();
    const numbers = rows.map((row) =>
      Number(str(row.externalKey).split('#')[1] ?? 0),
    );
    return Math.max(4830, ...numbers) + 1;
  }

  // The webhook.

  /** False for what did not come from GitHub. Everything else is handled, or has no task here. */
  async accept(
    body: Uint8Array,
    signature: string | undefined,
    event: string | undefined,
  ): Promise<boolean> {
    const app = await this.enabledApp();
    if (!app || !signature || this.isDemoApp(app)) return false;
    let secret: string;
    try {
      secret = this.open(str(app.webhookSecret));
    } catch {
      return false;
    }
    const expected = Buffer.from(
      `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`,
    );
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given))
      return false;
    await this.noteApp({ lastWebhookAt: new Date() });
    if (event !== 'issues' && event !== 'pull_request') return true;
    const payload = JSON.parse(Buffer.from(body).toString('utf8')) as Row;
    const repo = str((payload.repository as Row | undefined)?.full_name);
    const issue = payload[event === 'issues' ? 'issue' : 'pull_request'] as
      Row | undefined;
    if (!repo || !issue) return true;
    const found = issueOf(repo, issue);
    const row = await this.taskFollowing(found.key);
    if (!row) return true;
    if (payload.action === 'deleted') await this.fail(row, GITHUB_NOT_FOUND);
    // A moved issue's old number stops answering; the next read follows it to its new home.
    else if (payload.action !== 'transferred')
      await this.apply(str(row.id), found);
    return true;
  }
}
