import { createHash, randomBytes } from 'node:crypto';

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
import type { FileContent } from '../../support/files.js';
import { appendTaskEntry, updateTaskIf } from '../../support/tasks.js';
import {
  type ExternalAssignee,
  type ExternalContainer,
  ExternalApiError,
  type ExternalGateway,
  type ExternalIssue,
} from './types.js';

type Row = Record<string, unknown>;

/** How long a task goes without being read again; a webhook usually says first. */
const RESYNC_AFTER_MS = 5 * 60_000;
/** How many tasks one run reads: well inside every platform's hourly limit, whatever the number of tasks. */
const BATCH = 20;
/** A task read this recently is not read again as it is opened. */
const REFRESH_FRESH_MS = 15_000;
/**
 * How long a token's list of containers is kept: a platform takes a second or so to list them, and every field that
 * offers them asks again. One made meanwhile shows a few minutes late, and can still be typed.
 */
const CONTAINERS_KEPT_MS = 5 * 60_000;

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

export const str = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';
const dateOf = (value: unknown): Date | null =>
  value === null || value === undefined ? null : new Date(value as string);

/** Drops the application's own attachment links, which mean nothing on another platform; the name stays. */
export const withoutAttachments = (markdown: string | null): string | null =>
  markdown === null
    ? null
    : markdown.replace(/!?\[([^\]]*)\]\(attachment:\/\/[^)\s]+\)/gu, '$1');

/** The demo dataset's tasks, which no platform is ever asked about (`supportDemoRecords`); a few dozen at most. */
export async function demoTaskIds(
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
 * A task of ours becomes this issue on `platform`, as at `now`: its words become the issue's, and its timeline says it
 * follows it. The demo dataset writes its tasks on other platforms through this, on the story's clock.
 */
/** Who the issue is assigned to, for the task's row; nothing where the answer did not say, so what it holds stays. */
const assigneeValue = (
  issue: ExternalIssue,
): { externalAssignee?: string | null } =>
  issue.assignee === undefined
    ? {}
    : { externalAssignee: issue.assignee?.slice(0, 255) ?? null };

export async function writeFollowing(
  connection: DatabaseConnection,
  platform: string,
  row: Row,
  issue: ExternalIssue,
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
      externalPlatform: platform,
      externalKey: issue.key,
      externalUrl: issue.url,
      syncStatus: 'synced',
      syncError: null,
      syncedAt: now,
      externalUpdatedAt: issue.updatedAt,
      ...assigneeValue(issue),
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
    // The label as the platform writes it, and the address that says what it is.
    changes: [
      { field: 'externalPlatform', from: null, to: platform },
      { field: 'externalKey', from: null, to: issue.label },
      { field: 'externalUrl', from: null, to: issue.url },
      ...(issue.title === str(row.title)
        ? []
        : [{ field: 'title', from: str(row.title), to: issue.title }]),
    ],
  });
}

/** A new issue's words, and whose task it is, for a platform that names an owner (NocoBase Studio, by email). */
export interface NewIssueInput {
  readonly title: string;
  readonly description: string | null;
  /** The email of the task's owner. */
  readonly ownerEmail?: string | null;
  /** Who it is given to on the platform, from `assignees`; left out, the platform's own default. */
  readonly assignee?: string | null;
}

export interface ExternalLogger {
  warn(context: Record<string, unknown>, message: string): void;
}

/** What tells one platform's connection and tasks apart from another's. */
export interface ExternalPlatformConfig {
  /** As `tasks.externalPlatform` stores it: `github`, `linear`… */
  readonly platform: string;
  /** The table of its one connection, with `token`, `login`, `defaultRepo`, `enabled` and the sync columns. */
  readonly appTable: string;
  /** The connection's row id. */
  readonly appId: string;
  /** What its secrets are sealed for. */
  readonly secretPurpose: string;
  /** The gateway's code for an issue gone or out of reach, which marks a task as failing rather than the connection. */
  readonly notFoundCode: string;
  /** The demo dataset's connection: its placeholder token, the account it says it is and its default container. */
  readonly demo: {
    readonly token: string;
    readonly login: string;
    readonly container: string;
  };
}

/**
 * Tasks that follow a record on another platform, one connection per platform. The platform says what such a task is
 * called, what it says and whether it is done; its owner, due time and tickets stay here. A webhook usually brings a
 * change, and a short schedule reads every task again, so one missed delivery, or a deployment the platform cannot
 * reach, costs minutes and nothing else. A platform supplies its gateway, how its links read and its webhook.
 */
export abstract class ExternalTaskService<Ref> {
  constructor(
    protected readonly database: DatabaseManager,
    private readonly secrets: SecretsService,
    protected readonly runtime: () => LifecycleRuntime,
    protected readonly logger: ExternalLogger,
    readonly config: ExternalPlatformConfig,
  ) {}

  /** A gateway on this token; `connection` is the transaction the caller is in, should the gateway read through it. */
  abstract gatewayFor(
    token: string,
    connection?: DatabaseConnection,
  ): ExternalGateway<Ref>;

  /** A pasted link, or the platform's short form; null for anything else, so only the platform is ever asked. */
  abstract parseRef(text: string): Ref | null;

  /** Whether a new issue on this platform can take the task's files; GitHub's API takes none. */
  get supportsFiles(): boolean {
    return false;
  }

  /**
   * A new issue's description from a task's: its links to our files (`attachment://`), which the platform could not
   * open, become the name alone, unless the platform takes files (`supportsFiles`), which then uploads `files` there
   * and links them in their place.
   */
  protected issueBody(
    _app: Row,
    markdown: string | null,
    _files: readonly FileContent[],
    _connection?: DatabaseConnection,
  ): Promise<string | null> {
    return Promise.resolve(withoutAttachments(markdown));
  }

  /** Whether a container is written as this platform writes one (`owner/repo`, a team key…). */
  validContainer(value: string): boolean {
    return value.trim().length > 0;
  }

  get platform(): string {
    return this.config.platform;
  }

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  private sealOptions() {
    return { purpose: this.config.secretPurpose, aad: [this.config.appId] };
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

  /** Whether this is the demo dataset's connection, whose token is the placeholder. */
  isDemoApp(app: Row): boolean {
    try {
      return this.open(str(app.token)) === this.config.demo.token;
    } catch {
      return false;
    }
  }

  /**
   * The demo dataset's connection, made inside its import when the installation has none: the placeholder token, the
   * made-up container as the default, and a webhook secret nothing will use. Nothing when one is there, or when the
   * application cannot seal a token.
   */
  async createDemoConnection(
    connection: DatabaseConnection,
  ): Promise<string | null> {
    if (!this.canSeal) return null;
    const existing = await connection.query
      .selectFrom(this.config.appTable)
      .select('id')
      .where('id', '=', this.config.appId)
      .executeTakeFirst();
    if (existing) return null;
    const now = new Date();
    await connection.repository(this.config.appTable).createOne({
      values: {
        id: this.config.appId,
        token: this.seal(this.config.demo.token),
        login: this.config.demo.login,
        defaultRepo: this.config.demo.container,
        enabled: true,
        webhookSecret: this.seal(this.newWebhookSecret()),
        lastError: null,
        createdAt: now,
        updatedAt: now,
        ...this.demoConnectionValues(),
      },
    });
    return this.config.appId;
  }

  /** What else a platform's demo connection stores, such as the site it says it is on. */
  protected demoConnectionValues(): Record<string, unknown> {
    return {};
  }

  protected root(): DatabaseConnection {
    return this.database.connection();
  }

  async app(): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom(this.config.appTable)
      .selectAll()
      .where('id', '=', this.config.appId)
      .executeTakeFirst();
  }

  /** The connection a task may use now, or nothing. */
  async enabledApp(): Promise<Row | undefined> {
    const app = await this.app();
    return app?.enabled ? app : undefined;
  }

  /** Saves the connection: the row there is, or the first. */
  async save(values: RepositoryRecord, exists: boolean): Promise<void> {
    const apps = this.root().repository(this.config.appTable);
    if (exists)
      await apps.updateMany({ filter: { id: this.config.appId }, values });
    else await apps.createOne({ values });
  }

  /**
   * Forgets the connection: its token, its account and its webhook's secret. Tasks following an issue keep what they
   * last read and are read again once the platform is connected anew.
   */
  async disconnect(): Promise<void> {
    await this.root()
      .repository(this.config.appTable)
      .deleteMany({ filter: { id: this.config.appId } });
  }

  protected gatewayOf(
    app: Row,
    connection?: DatabaseConnection,
  ): ExternalGateway<Ref> {
    return this.gatewayFor(this.open(str(app.token)), connection);
  }

  protected async noteApp(values: RepositoryRecord): Promise<void> {
    await this.root()
      .repository(this.config.appTable)
      .updateMany({ filter: { id: this.config.appId }, values });
  }

  // Linking.

  // Per token, by a digest of it so that the token itself is not kept in memory twice; this process only.
  private readonly containerLists = new Map<
    string,
    { readonly at: number; readonly list: readonly ExternalContainer[] }
  >();

  // Per token and container, by a digest; this process only.
  private readonly assigneeLists = new Map<
    string,
    { readonly at: number; readonly list: readonly ExternalAssignee[] }
  >();

  /** Who a new issue in the container can be given to, kept for a few minutes. */
  async assignees(
    app: Row,
    container: string,
  ): Promise<readonly ExternalAssignee[]> {
    const token = this.open(str(app.token));
    const key = createHash('sha256')
      .update(`${token}\n${container.trim().toLowerCase()}`)
      .digest('hex');
    const now = Date.now();
    const kept = this.assigneeLists.get(key);
    if (kept && now - kept.at < CONTAINERS_KEPT_MS) return kept.list;
    const list = await this.gatewayFor(token).assignees(container.trim());
    for (const [other, entry] of this.assigneeLists)
      if (now - entry.at >= CONTAINERS_KEPT_MS)
        this.assigneeLists.delete(other);
    this.assigneeLists.set(key, { at: now, list });
    return list;
  }

  /** Where the connection's token can open an issue. */
  async repositories(app: Row): Promise<readonly ExternalContainer[]> {
    return this.repositoriesFor(this.open(str(app.token)));
  }

  /** Where a token can open an issue, kept for a few minutes. */
  async repositoriesFor(token: string): Promise<readonly ExternalContainer[]> {
    const key = createHash('sha256').update(token).digest('hex');
    const now = Date.now();
    const kept = this.containerLists.get(key);
    if (kept && now - kept.at < CONTAINERS_KEPT_MS) return kept.list;
    const list = await this.gatewayFor(token).repositories();
    for (const [other, entry] of this.containerLists)
      if (now - entry.at >= CONTAINERS_KEPT_MS)
        this.containerLists.delete(other);
    this.containerLists.set(key, { at: now, list });
    return list;
  }

  /** What the platform says of an issue now. */
  async read(app: Row, ref: Ref): Promise<ExternalIssue> {
    return this.gatewayOf(app).issue(ref);
  }

  /**
   * Inside the caller's transaction, a task created from this issue just now follows it. An issue already done
   * completes it.
   */
  async follow(
    connection: DatabaseConnection,
    taskId: string,
    issue: ExternalIssue,
    actorId: string,
  ): Promise<void> {
    const row = await this.internalTask(connection, taskId, issue);
    const now = new Date();
    await writeFollowing(connection, this.platform, row, issue, now, actorId);
    if (issue.closed && row.status === 'todo')
      await this.runtime().fire(TASK_LIFECYCLE, taskId, 'complete', {
        actor: { id: actorId },
        requestId: `${this.platform}:link:${taskId}:${issue.updatedAt.getTime()}`,
        transaction: connection,
      });
  }

  /**
   * A new issue on the platform with a task's words, before there is a task: its description without our attachment
   * links, which the platform could not open.
   */
  async openIssue(
    app: Row,
    container: string,
    input: NewIssueInput,
    connection?: DatabaseConnection,
    /** The task's files, sent with it where the platform takes files. */
    files: readonly FileContent[] = [],
  ): Promise<ExternalIssue> {
    return this.newIssue(app, container, input, files, connection);
  }

  /**
   * Where both ways of opening an issue meet: its description written by `issueBody`, then the issue. A platform that
   * takes files only on an issue that exists (Jira) opens it first and sends them after.
   */
  protected async newIssue(
    app: Row,
    container: string,
    input: NewIssueInput,
    files: readonly FileContent[],
    connection?: DatabaseConnection,
  ): Promise<ExternalIssue> {
    return this.gatewayOf(app, connection).createIssue(container, {
      title: input.title,
      body: await this.issueBody(app, input.description, files, connection),
      ...(input.assignee ? { assignee: input.assignee } : {}),
    });
  }

  /** A task that can still become external. */
  private async internalTask(
    connection: DatabaseConnection,
    taskId: string,
    issue: ExternalIssue | null,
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
        .where('externalPlatform', '=', this.platform)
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
          externalAssignee: null,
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
            field: 'externalPlatform',
            from: str(row.externalPlatform) || this.platform,
            to: null,
          },
          {
            field: 'externalKey',
            from: this.labelOf(str(row.externalUrl), str(row.externalKey)),
            to: null,
          },
          { field: 'externalUrl', from: str(row.externalUrl), to: null },
        ],
      });
    });
  }

  /** How a stored issue reads to people, from its address and key. */
  abstract labelOf(url: string, key: string): string;

  /** The reference a stored task reads its issue again by. */
  protected refOfRow(row: Row): Ref | null {
    return this.parseRef(str(row.externalKey));
  }

  // Following the issue.

  /** Brings a task to what its issue says. An older answer than the one it has changes nothing. */
  protected async apply(taskId: string, issue: ExternalIssue): Promise<void> {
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
      const moved =
        issue.key !== str(row.externalKey) ||
        issue.url !== str(row.externalUrl);
      const values = {
        ...sync,
        externalUpdatedAt: issue.updatedAt,
        ...assigneeValue(issue),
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
    issue: ExternalIssue,
  ): Promise<void> {
    await this.runtime().fire(TASK_LIFECYCLE, taskId, transition, {
      actor: SYSTEM_ACTOR,
      requestId: `${this.platform}:${taskId}:${transition}:${issue.updatedAt.getTime()}`,
      transaction: connection,
    });
  }

  /** The issue is gone, or out of the token's reach: the task says so, and its owner hears once. */
  protected async fail(row: Row, code: string): Promise<void> {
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
      await noticeSafely(
        connection,
        `${this.platform}SyncFailed`,
        (savepoint) =>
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
   * rate limit, the platform being away) stops the run and shows in settings, and every task is simply read again later.
   */
  /**
   * Reads a task's issue now, as someone opens it, rather than waiting for the schedule: false when there is nothing to
   * read (not this platform's, the demo's, the connection off) or it was read within `freshMs`. A lost issue marks the
   * task as the schedule would; any other failure leaves it to the schedule.
   */
  async refresh(taskId: string, freshMs = REFRESH_FRESH_MS): Promise<boolean> {
    const app = await this.enabledApp();
    if (!app || this.isDemoApp(app)) return false;
    const root = this.root();
    const row: Row | undefined = await root.query
      .selectFrom('tasks')
      .selectAll()
      .where('id', '=', taskId)
      .where('externalPlatform', '=', this.platform)
      .executeTakeFirst();
    if (!row) return false;
    const synced = dateOf(row.syncedAt);
    if (synced && Date.now() - synced.getTime() < freshMs) return false;
    if ((await demoTaskIds(root)).includes(taskId)) return false;
    const ref = this.refOfRow(row);
    if (!ref) return false;
    try {
      await this.apply(taskId, await this.gatewayOf(app).issue(ref));
      return true;
    } catch (error) {
      if (
        error instanceof ExternalApiError &&
        error.code === this.config.notFoundCode
      ) {
        await this.fail(row, error.code);
        return true;
      }
      this.logger.warn(
        {
          taskId,
          error: error instanceof Error ? error.message : String(error),
        },
        'An issue could not be read as its task was opened.',
      );
      return false;
    }
  }

  async reconcile(now: Date = new Date()): Promise<void> {
    const app = await this.enabledApp();
    // The demo's connection has nothing to read: its tasks are the story's, and others would only read as lost.
    if (!app || this.isDemoApp(app)) return;
    let gateway: ExternalGateway<Ref>;
    try {
      gateway = this.gatewayOf(app);
    } catch {
      await this.noteApp({ lastError: 'SECRET_UNAVAILABLE' });
      return;
    }
    const due = new Date(now.getTime() - RESYNC_AFTER_MS);
    const root = this.root();
    // The demo's tasks follow made-up records: what the story says of them is all there is.
    const demo = await demoTaskIds(root);
    let query = root.query
      .selectFrom('tasks')
      .selectAll()
      .where('externalPlatform', '=', this.platform)
      .where('syncedAt', '<', due);
    if (demo.length > 0) query = query.where('id', 'not in', [...demo]);
    const rows = await query.orderBy('syncedAt', 'asc').limit(BATCH).execute();
    let lastError: string | null = null;
    for (const row of rows as Row[]) {
      const ref = this.refOfRow(row);
      if (!ref) {
        await this.fail(row, this.config.notFoundCode);
        continue;
      }
      try {
        await this.apply(str(row.id), await gateway.issue(ref));
      } catch (error) {
        if (error instanceof ExternalApiError) {
          if (error.code === this.config.notFoundCode) {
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
          'An issue could not be applied to its task.',
        );
      }
    }
    await this.noteApp({ lastSyncAt: now, lastError });
  }

  /** The task following this issue, unless it is one of the demo's. */
  protected async taskFollowing(key: string): Promise<Row | undefined> {
    const root = this.root();
    const row: Row | undefined = await root.query
      .selectFrom('tasks')
      .selectAll()
      .where('externalPlatform', '=', this.platform)
      .where('externalKey', '=', key)
      .executeTakeFirst();
    if (!row || (await demoTaskIds(root)).includes(str(row.id)))
      return undefined;
    return row;
  }
}
