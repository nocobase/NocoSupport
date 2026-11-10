import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

import type { SecretsService } from '@nocobase/app-server/secrets';
import type {
  DatabaseConnection,
  DatabaseManager,
  RepositoryRecord,
} from '@nocobase/db';
import { SYSTEM_ACTOR, type LifecycleRuntime } from '@nocobase/lifecycle';

import { TASK_LIFECYCLE } from '../../lifecycles/tasks.js';
import { noticeSafely, recordNotices } from '../../support/inbox.js';
import { taskPath } from '../../support/inbox-senders.js';
import { appendTaskEntry, updateTaskIf } from '../../support/tasks.js';
import {
  GITHUB_NOT_FOUND,
  GithubApiError,
  GithubGateway,
  type GithubIssue,
  type GithubRef,
  githubLabelOf,
  issueOf,
  parseGithubRef,
} from './gateway.js';
import {
  DEMO_GITHUB_LOGIN,
  DEMO_GITHUB_REPO,
  DEMO_GITHUB_TOKEN,
  DemoGithubGateway,
} from './demo-gateway.js';

type Row = Record<string, unknown>;

type GithubRepositoryRow = {
  readonly fullName: string;
  readonly private: boolean;
};

/**
 * How long a token's repository list is kept: GitHub takes a second or so to list them, and every field that offers
 * them asks again. A repository made meanwhile shows a few minutes late, and can still be typed.
 */
const REPOSITORIES_KEPT_MS = 5 * 60_000;

export const GITHUB_SECRET_PURPOSE = 'support-github-credentials';
export const GITHUB_APP_ID = 'github';
export const GITHUB_PLATFORM = 'github';

/** How long a task goes without being read again; a webhook usually says first. */
const RESYNC_AFTER_MS = 5 * 60_000;
/** How many tasks one run reads: well inside GitHub's hourly limit, whatever the number of tasks. */
const BATCH = 20;

export interface GithubOptions {
  readonly apiUrl?: string;
  readonly webUrl?: string;
}

interface GithubLogger {
  warn(context: Record<string, unknown>, message: string): void;
}

/** Why a task cannot take or drop an external link, for the route to say. */
export class TaskExternalError extends Error {
  constructor(
    readonly reason:
      | 'TASK_NOT_FOUND'
      | 'TASK_ALREADY_EXTERNAL'
      | 'TASK_NOT_EXTERNAL'
      | 'EXTERNAL_ALREADY_LINKED'
      | 'RECORD_CHANGED',
    readonly detail?: Readonly<Record<string, string | number>>,
  ) {
    super(reason);
    this.name = 'TaskExternalError';
  }
}

const str = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';
const dateOf = (value: unknown): Date | null =>
  value === null || value === undefined ? null : new Date(value as string);

/** Drops the application's own attachment links, which mean nothing on GitHub; the name stays. */
const withoutAttachments = (markdown: string | null): string | null =>
  markdown === null
    ? null
    : markdown.replace(/!?\[([^\]]*)\]\(attachment:\/\/[^)\s]+\)/gu, '$1');

/** The demo dataset's tasks, which GitHub is never asked about (`supportDemoRecords`); a few dozen at most. */
async function demoTaskIds(
  connection: DatabaseConnection,
): Promise<readonly string[]> {
  const rows = await connection.query
    .selectFrom('supportDemoRecords')
    .select('recordId')
    .where('collection', '=', 'tasks')
    .execute();
  return rows.map((row) => str(row.recordId));
}

/**
 * A task of ours becomes this issue, as at `now`: its words become the issue's, and its timeline says it follows it.
 * The demo dataset writes its GitHub tasks through this, on the story's clock.
 */
export async function writeFollowing(
  connection: DatabaseConnection,
  row: Row,
  issue: GithubIssue,
  now: Date,
  actorId: string,
): Promise<void> {
  const taskId = str(row.id);
  const saved = await updateTaskIf(
    connection,
    taskId,
    Number(row.lifecycleVersion),
    {
      source: 'external',
      externalPlatform: GITHUB_PLATFORM,
      externalKey: issue.key,
      externalUrl: issue.url,
      syncStatus: 'synced',
      syncError: null,
      syncedAt: now,
      externalUpdatedAt: issue.updatedAt,
      title: issue.title,
      description: issue.body,
      updatedAt: now,
    },
  );
  if (!saved) throw new TaskExternalError('RECORD_CHANGED');
  await appendTaskEntry(connection, {
    taskId,
    at: now,
    type: 'activity',
    actorType: 'person',
    actorId,
    action: 'externalLinked',
    // The label as GitHub writes it, and the address that says whether it is an issue or a pull request.
    changes: [
      { field: 'externalKey', from: null, to: issue.label },
      { field: 'externalUrl', from: null, to: issue.url },
      ...(issue.title === str(row.title)
        ? []
        : [{ field: 'title', from: str(row.title), to: issue.title }]),
    ],
  });
}

/**
 * Tasks that are GitHub issues. GitHub says what such a task is called, what it says and whether it is done; its owner,
 * due time and tickets stay here. A webhook usually brings a change, and a short schedule reads every task again, so one
 * missed delivery, or a deployment GitHub cannot reach, costs minutes and nothing else.
 */
export class SupportGithubService {
  constructor(
    private readonly database: DatabaseManager,
    private readonly secrets: SecretsService,
    private readonly runtime: () => LifecycleRuntime,
    private readonly options: GithubOptions,
    private readonly logger: GithubLogger,
  ) {}

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  private sealOptions() {
    return { purpose: GITHUB_SECRET_PURPOSE, aad: [GITHUB_APP_ID] };
  }

  seal(value: string): string {
    return this.secrets.seal(value, this.sealOptions());
  }

  open(sealed: string): string {
    return this.secrets.open(sealed, this.sealOptions());
  }

  newWebhookSecret(): string {
    return randomBytes(32).toString('hex');
  }

  /** `connection`: the transaction the caller is in, which the demo's numbering reads through. */
  gatewayFor(token: string, connection?: DatabaseConnection): GithubGateway {
    // The demo's connection plays GitHub without reaching it.
    if (token === DEMO_GITHUB_TOKEN)
      return new DemoGithubGateway(() =>
        this.nextDemoNumber(connection ?? this.root()),
      );
    return new GithubGateway(token, this.options.apiUrl);
  }

  /** Whether this is the demo dataset's connection, whose token is the placeholder. */
  isDemoApp(app: Row): boolean {
    try {
      return this.open(str(app.token)) === DEMO_GITHUB_TOKEN;
    } catch {
      return false;
    }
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

  /**
   * The demo dataset's connection, made inside its import when the installation has none: the placeholder token, the
   * made-up repository as the default, and a webhook secret nothing will use. Nothing when one is there, or when the
   * application cannot seal a token.
   */
  async createDemoConnection(
    connection: DatabaseConnection,
  ): Promise<string | null> {
    if (!this.canSeal) return null;
    const existing = await connection.query
      .selectFrom('supportGithubApps')
      .select('id')
      .where('id', '=', GITHUB_APP_ID)
      .executeTakeFirst();
    if (existing) return null;
    const now = new Date();
    await connection.repository('supportGithubApps').createOne({
      values: {
        id: GITHUB_APP_ID,
        token: this.seal(DEMO_GITHUB_TOKEN),
        login: DEMO_GITHUB_LOGIN,
        defaultRepo: DEMO_GITHUB_REPO,
        enabled: true,
        webhookSecret: this.seal(this.newWebhookSecret()),
        lastError: null,
        createdAt: now,
        updatedAt: now,
      },
    });
    return GITHUB_APP_ID;
  }

  parseRef(text: string): GithubRef | null {
    return parseGithubRef(text, this.options.webUrl);
  }

  private root(): DatabaseConnection {
    return this.database.connection();
  }

  async app(): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom('supportGithubApps')
      .selectAll()
      .where('id', '=', GITHUB_APP_ID)
      .executeTakeFirst();
  }

  /** The connection a task may use now, or nothing. */
  async enabledApp(): Promise<Row | undefined> {
    const app = await this.app();
    return app?.enabled ? app : undefined;
  }

  /** Saves the connection: the row there is, or the first. */
  async save(values: RepositoryRecord, exists: boolean): Promise<void> {
    const apps = this.root().repository('supportGithubApps');
    if (exists)
      await apps.updateMany({ filter: { id: GITHUB_APP_ID }, values });
    else await apps.createOne({ values });
  }

  /**
   * Forgets the connection: its token, its account and its webhook's secret. Tasks following an issue keep what they
   * last read and are read again once GitHub is connected anew.
   */
  async disconnect(): Promise<void> {
    await this.root()
      .repository('supportGithubApps')
      .deleteMany({ filter: { id: GITHUB_APP_ID } });
  }

  private gatewayOf(app: Row, connection?: DatabaseConnection): GithubGateway {
    return this.gatewayFor(this.open(str(app.token)), connection);
  }

  private async noteApp(values: RepositoryRecord): Promise<void> {
    await this.root()
      .repository('supportGithubApps')
      .updateMany({ filter: { id: GITHUB_APP_ID }, values });
  }

  // Linking.

  // Per token, by a digest of it so that the token itself is not kept in memory twice; this process only.
  private readonly repositoryLists = new Map<
    string,
    { readonly at: number; readonly list: readonly GithubRepositoryRow[] }
  >();

  /** The repositories the connection's token reaches that take issues. */
  async repositories(app: Row): Promise<readonly GithubRepositoryRow[]> {
    return this.repositoriesFor(this.open(str(app.token)));
  }

  /** The repositories a token reaches that take issues, kept for a few minutes. */
  async repositoriesFor(
    token: string,
  ): Promise<readonly GithubRepositoryRow[]> {
    const key = createHash('sha256').update(token).digest('hex');
    const now = Date.now();
    const kept = this.repositoryLists.get(key);
    if (kept && now - kept.at < REPOSITORIES_KEPT_MS) return kept.list;
    const list = await this.gatewayFor(token).repositories();
    for (const [other, entry] of this.repositoryLists)
      if (now - entry.at >= REPOSITORIES_KEPT_MS)
        this.repositoryLists.delete(other);
    this.repositoryLists.set(key, { at: now, list });
    return list;
  }

  /** What GitHub says of an issue or a pull request now. */
  async read(app: Row, ref: GithubRef): Promise<GithubIssue> {
    return this.gatewayOf(app).issue(ref);
  }

  /** Makes a task this issue. What it said so far stays on its timeline: the issue's words replace it. */
  async link(
    app: Row,
    taskId: string,
    ref: GithubRef,
    actorId: string,
  ): Promise<void> {
    const issue = await this.read(app, ref);
    await this.database.transaction(async (connection) => {
      await this.follow(connection, taskId, issue, actorId, true);
    });
  }

  /**
   * Inside the caller's transaction, a task of ours becomes this issue: a task created from it just now, or one that
   * had words of its own, which `keepDescription` moves to a note. A closed issue completes it.
   */
  async follow(
    connection: DatabaseConnection,
    taskId: string,
    issue: GithubIssue,
    actorId: string,
    keepDescription = false,
  ): Promise<void> {
    const row = await this.internalTask(connection, taskId, issue);
    const now = new Date();
    const description = row.description ? str(row.description) : null;
    if (keepDescription && description && description !== issue.body)
      await appendTaskEntry(connection, {
        taskId,
        at: now,
        type: 'note',
        actorType: 'person',
        actorId,
        content: description,
      });
    await this.becomeExternal(connection, row, issue, now, actorId);
    if (issue.closed && row.status === 'todo')
      await this.runtime().fire(TASK_LIFECYCLE, taskId, 'complete', {
        actor: { id: actorId },
        requestId: `github:link:${taskId}:${issue.updatedAt.getTime()}`,
        transaction: connection,
      });
  }

  /** Opens an issue from a task, which then is that issue. */
  async createIssue(
    app: Row,
    taskId: string,
    repo: string,
    actorId: string,
  ): Promise<void> {
    const before = await this.internalTask(this.root(), taskId, null);
    const issue = await this.gatewayOf(app).createIssue(repo, {
      title: str(before.title),
      body: withoutAttachments(
        before.description ? str(before.description) : null,
      ),
    });
    await this.database.transaction(async (connection) => {
      const row = await this.internalTask(connection, taskId, issue);
      await this.becomeExternal(connection, row, issue, new Date(), actorId);
    });
  }

  /**
   * A new issue on GitHub with a task's words, before there is a task: its description without our attachment links,
   * which GitHub could not open.
   */
  async openIssue(
    app: Row,
    repo: string,
    input: { readonly title: string; readonly description: string | null },
    connection?: DatabaseConnection,
  ): Promise<GithubIssue> {
    return this.gatewayOf(app, connection).createIssue(repo, {
      title: input.title,
      body: withoutAttachments(input.description),
    });
  }

  /** A task that can still become external. */
  private async internalTask(
    connection: DatabaseConnection,
    taskId: string,
    issue: GithubIssue | null,
  ): Promise<Row> {
    const row = await connection.repository('tasks').findOne({
      filter: { id: taskId },
    });
    if (!row) throw new TaskExternalError('TASK_NOT_FOUND');
    if (row.source === 'external')
      throw new TaskExternalError('TASK_ALREADY_EXTERNAL');
    if (issue) {
      const taken = await connection.query
        .selectFrom('tasks')
        .select(['id', 'number'])
        .where('externalPlatform', '=', GITHUB_PLATFORM)
        .where('externalKey', '=', issue.key)
        .executeTakeFirst();
      if (taken)
        throw new TaskExternalError('EXTERNAL_ALREADY_LINKED', {
          taskId: str(taken.id),
          number: Number(taken.number),
        });
    }
    return row;
  }

  private async becomeExternal(
    connection: DatabaseConnection,
    row: Row,
    issue: GithubIssue,
    now: Date,
    actorId: string,
  ): Promise<void> {
    await writeFollowing(connection, row, issue, now, actorId);
  }

  /** Back to a task of our own, as it reads now; the issue goes on without it. */
  async unlink(taskId: string, actorId: string): Promise<void> {
    await this.database.transaction(async (connection) => {
      const row = await connection.repository('tasks').findOne({
        filter: { id: taskId },
      });
      if (!row) throw new TaskExternalError('TASK_NOT_FOUND');
      if (row.source !== 'external')
        throw new TaskExternalError('TASK_NOT_EXTERNAL');
      const now = new Date();
      const saved = await updateTaskIf(
        connection,
        taskId,
        Number(row.lifecycleVersion),
        {
          source: 'internal',
          externalPlatform: null,
          externalKey: null,
          externalUrl: null,
          syncStatus: null,
          syncError: null,
          syncedAt: null,
          externalUpdatedAt: null,
          updatedAt: now,
        },
      );
      if (!saved) throw new TaskExternalError('RECORD_CHANGED');
      await appendTaskEntry(connection, {
        taskId,
        at: now,
        type: 'activity',
        actorType: 'person',
        actorId,
        action: 'externalUnlinked',
        changes: [
          {
            field: 'externalKey',
            from: githubLabelOf(str(row.externalUrl), str(row.externalKey))
              .label,
            to: null,
          },
          { field: 'externalUrl', from: str(row.externalUrl), to: null },
        ],
      });
    });
  }

  // Following the issue.

  /** Brings a task to what its issue says. An older answer than the one it has changes nothing. */
  private async apply(taskId: string, issue: GithubIssue): Promise<void> {
    await this.database.transaction(async (connection) => {
      const row = await connection.repository('tasks').findOne({
        filter: { id: taskId },
      });
      if (!row || row.source !== 'external') return;
      const now = new Date();
      const known = dateOf(row.externalUpdatedAt);
      const sync = {
        syncStatus: 'synced',
        syncError: null,
        syncedAt: now,
      };
      if (known && issue.updatedAt < known) {
        await connection
          .repository('tasks')
          .updateMany({ filter: { id: taskId }, values: sync });
        return;
      }
      const changes: { field: string; from: unknown; to: unknown }[] = [];
      if (issue.title && issue.title !== str(row.title))
        changes.push({ field: 'title', from: str(row.title), to: issue.title });
      if (issue.body !== (row.description ?? null))
        changes.push({ field: 'description', from: null, to: null });
      const moved = issue.key !== str(row.externalKey);
      const values = {
        ...sync,
        externalUpdatedAt: issue.updatedAt,
        ...(moved ? { externalKey: issue.key, externalUrl: issue.url } : {}),
      };
      if (changes.length) {
        const saved = await updateTaskIf(
          connection,
          taskId,
          Number(row.lifecycleVersion),
          {
            ...values,
            ...(issue.title ? { title: issue.title } : {}),
            description: issue.body,
            updatedAt: now,
          },
        );
        // Someone changed its owner or due time just now: the next read brings this.
        if (!saved) return;
        await appendTaskEntry(connection, {
          taskId,
          at: now,
          type: 'activity',
          actorType: 'system',
          actorId: null,
          action: 'externalUpdated',
          changes,
        });
      } else {
        await connection
          .repository('tasks')
          .updateMany({ filter: { id: taskId }, values });
      }
      const status = str(row.status);
      if (status === 'todo' && issue.closed)
        await this.fireFrom(connection, taskId, 'complete', issue);
      else if (status === 'done' && !issue.closed)
        await this.fireFrom(connection, taskId, 'reopen', issue);
    });
  }

  private async fireFrom(
    connection: DatabaseConnection,
    taskId: string,
    transition: 'complete' | 'reopen',
    issue: GithubIssue,
  ): Promise<void> {
    await this.runtime().fire(TASK_LIFECYCLE, taskId, transition, {
      actor: SYSTEM_ACTOR,
      requestId: `github:${taskId}:${transition}:${issue.updatedAt.getTime()}`,
      transaction: connection,
    });
  }

  /** The issue is gone, or out of the token's reach: the task says so, and its owner hears once. */
  private async fail(row: Row, code: string): Promise<void> {
    const taskId = str(row.id);
    await this.database.transaction(async (connection) => {
      await connection.repository('tasks').updateMany({
        filter: { id: taskId },
        values: {
          syncStatus: 'failed',
          syncError: code.slice(0, 64),
          syncedAt: new Date(),
        },
      });
      if (row.syncStatus === 'failed') return;
      await noticeSafely(connection, 'githubSyncFailed', (savepoint) =>
        recordNotices(savepoint, [
          {
            key: `taskSyncFailed:${taskId}:${Date.now()}`,
            userId: str(row.ownerId),
            type: 'taskSyncFailed',
            subject: { type: 'task', id: taskId, label: null },
            data: { task: { id: taskId, title: str(row.title) } },
            targetPath: taskPath(taskId),
            params: { label: str(row.title), title: str(row.title) },
          },
        ]),
      );
    });
  }

  /**
   * Reads the tasks longest unread. A task's own trouble stays on that task; trouble with the connection (the token, the
   * rate limit, GitHub being away) stops the run and shows in settings, and every task is simply read again later.
   */
  async reconcile(now: Date = new Date()): Promise<void> {
    const app = await this.enabledApp();
    // The demo's connection has nothing to read: its tasks are the story's, and others would only read as lost.
    if (!app || this.isDemoApp(app)) return;
    let gateway: GithubGateway;
    try {
      gateway = this.gatewayOf(app);
    } catch {
      await this.noteApp({ lastError: 'SECRET_UNAVAILABLE' });
      return;
    }
    const due = new Date(now.getTime() - RESYNC_AFTER_MS);
    const root = this.root();
    // The demo's tasks follow a made-up repository: what the story says of them is all there is.
    const demo = await demoTaskIds(root);
    let query = root.query
      .selectFrom('tasks')
      .selectAll()
      .where('externalPlatform', '=', GITHUB_PLATFORM)
      .where('syncedAt', '<', due);
    if (demo.length > 0) query = query.where('id', 'not in', [...demo]);
    const rows = await query.orderBy('syncedAt', 'asc').limit(BATCH).execute();
    let lastError: string | null = null;
    for (const row of rows as Row[]) {
      const ref = this.parseRef(str(row.externalKey));
      if (!ref) {
        await this.fail(row, GITHUB_NOT_FOUND);
        continue;
      }
      try {
        await this.apply(str(row.id), await gateway.issue(ref));
      } catch (error) {
        if (error instanceof GithubApiError) {
          if (error.code === GITHUB_NOT_FOUND) {
            await this.fail(row, error.code);
            continue;
          }
          lastError = error.code;
          break;
        }
        this.logger.warn(
          {
            taskId: str(row.id),
            error: error instanceof Error ? error.message : String(error),
          },
          'A GitHub issue could not be applied to its task.',
        );
      }
    }
    await this.noteApp({ lastSyncAt: now, lastError });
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
    const root = this.root();
    const row: Row | undefined = await root.query
      .selectFrom('tasks')
      .selectAll()
      .where('externalPlatform', '=', GITHUB_PLATFORM)
      .where('externalKey', '=', found.key)
      .executeTakeFirst();
    if (!row || (await demoTaskIds(root)).includes(str(row.id))) return true;
    if (payload.action === 'deleted') await this.fail(row, GITHUB_NOT_FOUND);
    // A moved issue's old number stops answering; the next read follows it to its new home.
    else if (payload.action !== 'transferred')
      await this.apply(str(row.id), found);
    return true;
  }
}
