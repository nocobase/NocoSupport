// Tasks that follow an issue on another platform, over `@nocobase/app-plugin-issue-tracking`: the plugin keeps the link
// and the issue as last read, the platform plugins speak to the platforms, and this says what an issue means for a
// task. The issue says the task's title, description and status; its owner, due time, notes and tickets stay here.

import { randomUUID } from 'node:crypto';

import {
  isIssueTrackingError,
  type IssueAssignee,
  type IssueComment,
  type IssueCommentRecord,
  type IssueContainer,
  type IssueLinkHandler,
  type IssueLinkRecord,
  type IssueTrackingService,
  type PreparedTracker,
  type TrackedIssue,
} from '@nocobase/app-plugin-issue-tracking/server';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { SYSTEM_ACTOR, type LifecycleRuntime } from '@nocobase/lifecycle';

import { TASK_LIFECYCLE } from '../../lifecycles/tasks.js';
import { noticeSafely, recordNotices } from '../../support/inbox.js';
import { taskPath } from '../../support/inbox-senders.js';
import { appendEntry } from '../../support/tickets.js';
import { appendTaskEntry, updateTaskIf } from '../../support/tasks.js';
import type { SupportTracker } from './tracker.js';

type Row = Record<string, unknown>;

/** The subject type of a task's links. */
export const TASK_SUBJECT = 'task';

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
 * A task of ours becomes the issue it was just linked to, as at `now`: its words become the issue's, and its timeline
 * says it follows it. The demo dataset writes its tasks on other platforms through this, on the story's clock.
 */
export async function writeFollowing(
  connection: DatabaseConnection,
  platform: string,
  row: Row,
  issue: TrackedIssue,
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

/**
 * The demo dataset's link of a task to its made-up issue, dated by the story; `lost`, the code of an issue the story says
 * is out of reach. The demo's links are never read (`frozen`), so this is all they say.
 */
export async function writeDemoLink(
  connection: DatabaseConnection,
  input: {
    readonly platform: string;
    readonly connectionId: string;
    readonly taskId: string;
    readonly issue: TrackedIssue;
    readonly at: Date;
    readonly lost?: string;
    readonly lostAt?: Date;
  },
): Promise<void> {
  const { issue } = input;
  await connection.query
    .insertInto('issueLinks')
    .values({
      id: randomUUID(),
      platform: input.platform,
      connectionId: input.connectionId,
      key: issue.key,
      label: issue.label,
      url: issue.url,
      subjectType: TASK_SUBJECT,
      subjectId: input.taskId,
      title: issue.title,
      body: issue.body,
      closed: issue.closed,
      kind: issue.kind,
      assignee: issue.assignee ?? null,
      externalUpdatedAt: issue.updatedAt,
      syncStatus: input.lost ? 'failed' : 'synced',
      syncError: input.lost ?? null,
      syncedAt: input.lost ? (input.lostAt ?? input.at) : input.at,
      createdAt: input.at,
      updatedAt: input.at,
    })
    .execute();
}

export interface TaskTrackingLogger {
  warn(context: Record<string, unknown>, message: string): void;
}

/** Tasks that follow issues: following, stopping, reading again, and what a change to an issue does to its task. */
export class SupportTaskTracking {
  constructor(
    private readonly database: DatabaseManager,
    private readonly issueTracking: () => IssueTrackingService,
    private readonly runtime: () => LifecycleRuntime,
    private readonly trackers: () => readonly SupportTracker[],
  ) {}

  /** Every platform a task can follow an issue on, GitHub's first. */
  list(): readonly SupportTracker[] {
    return this.trackers();
  }

  tracker(platform: string): SupportTracker | undefined {
    return this.trackers().find((tracker) => tracker.platform === platform);
  }

  /** The connected platforms, in order, with where a new issue would go on each. */
  async connected(): Promise<
    { platform: string; defaultRepo: string | null }[]
  > {
    const found = await Promise.all(
      this.trackers().map(async (tracker) =>
        (await tracker.connected())
          ? {
              platform: tracker.platform,
              defaultRepo: await tracker.defaultRepo(),
            }
          : null,
      ),
    );
    return found.filter((entry) => entry !== null);
  }

  /** The issue a pasted link names on the platform, read now. */
  read(tracker: SupportTracker, text: string): Promise<TrackedIssue> {
    return this.issueTracking().read({
      platform: tracker.platform,
      connectionId: tracker.connectionId,
      text,
    });
  }

  /**
   * The platform's tracker with support's connection opened, to open a new issue with inside the task's transaction
   * (the connection is read outside it).
   */
  prepare(tracker: SupportTracker): Promise<PreparedTracker> {
    return this.issueTracking().prepare({
      platform: tracker.platform,
      connectionId: tracker.connectionId,
    });
  }

  /** Where a new issue can go on a platform; nothing when it is not connected. */
  async containers(platform: string): Promise<readonly IssueContainer[]> {
    const tracker = this.tracker(platform);
    if (!tracker || !(await tracker.connected())) return [];
    return this.issueTracking().containers({
      platform,
      connectionId: tracker.connectionId,
    });
  }

  /** Who a new issue in the container can be given to; nothing when not connected or the container is no container. */
  async assignees(
    platform: string,
    container: string,
  ): Promise<readonly IssueAssignee[]> {
    const tracker = this.tracker(platform);
    if (
      !tracker ||
      !tracker.tracker.validContainer(container) ||
      !(await tracker.connected())
    )
      return [];
    return this.issueTracking().assignees({
      platform,
      connectionId: tracker.connectionId,
      container,
    });
  }

  /** The tasks that follow an issue on the platform. */
  async taskIdsOn(platform: string): Promise<string[]> {
    const rows = await this.database
      .connection()
      .query.selectFrom('issueLinks')
      .select('subjectId')
      .where('subjectType', '=', TASK_SUBJECT)
      .where('platform', '=', platform)
      .execute();
    return rows.map((row) => str(row.subjectId));
  }

  /** A task's link, if it follows an issue. Support keeps one per task. */
  async linkOf(
    taskId: string,
    connection?: DatabaseConnection,
  ): Promise<IssueLinkRecord | undefined> {
    return (
      await this.issueTracking().links(
        { type: TASK_SUBJECT, id: taskId },
        connection,
      )
    )[0];
  }

  /**
   * Inside the caller's transaction, a task created from this issue just now follows it. An issue already done
   * completes it. Another task following the issue is `EXTERNAL_ALREADY_LINKED`.
   */
  async follow(
    connection: DatabaseConnection,
    taskId: string,
    tracker: SupportTracker,
    issue: TrackedIssue,
    actorId: string,
  ): Promise<void> {
    const row = await connection
      .repository('tasks')
      .findOne({ filter: { id: taskId } });
    if (!row) throw new TaskExternalError('TASK_NOT_FOUND');
    if (row.source === 'external')
      throw new TaskExternalError('TASK_ALREADY_EXTERNAL');
    try {
      await this.issueTracking().link(
        connection,
        { type: TASK_SUBJECT, id: taskId },
        {
          platform: tracker.platform,
          connectionId: tracker.connectionId,
          issue,
        },
      );
    } catch (error) {
      if (!isIssueTrackingError(error, 'ISSUE_ALREADY_LINKED')) throw error;
      const other = error.details?.subjectId ?? '';
      const taken = other
        ? await connection.query
            .selectFrom('tasks')
            .select(['id', 'number'])
            .where('id', '=', other)
            .executeTakeFirst()
        : undefined;
      throw new TaskExternalError(
        'EXTERNAL_ALREADY_LINKED',
        taken ? { taskId: str(taken.id), number: Number(taken.number) } : {},
      );
    }
    const now = new Date();
    await writeFollowing(
      connection,
      tracker.platform,
      row,
      issue,
      now,
      actorId,
    );
    if (issue.closed && row.status === 'todo')
      await this.runtime().fire(TASK_LIFECYCLE, taskId, 'complete', {
        actor: { id: actorId },
        requestId: `${tracker.platform}:link:${taskId}:${issue.updatedAt.getTime()}`,
        transaction: connection,
      });
  }

  /** Back to a task of our own, as it reads now; the issue goes on without it. */
  async unlink(taskId: string, actorId: string): Promise<void> {
    await this.database.transaction(async (connection) => {
      const row = await connection
        .repository('tasks')
        .findOne({ filter: { id: taskId } });
      if (!row) throw new TaskExternalError('TASK_NOT_FOUND');
      if (row.source !== 'external')
        throw new TaskExternalError('TASK_NOT_EXTERNAL');
      const now = new Date();
      const saved = await updateTaskIf(
        connection,
        taskId,
        Number(row.lifecycleVersion),
        { source: 'internal', updatedAt: now },
      );
      if (!saved) throw new TaskExternalError('RECORD_CHANGED');
      const links = await this.issueTracking().links(
        { type: TASK_SUBJECT, id: taskId },
        connection,
      );
      for (const link of links)
        await this.issueTracking().unlink(link.id, connection);
      const link = links[0];
      await appendTaskEntry(connection, {
        taskId,
        at: now,
        type: 'activity',
        actorType: 'person',
        actorId,
        action: 'externalUnlinked',
        changes: [
          { field: 'externalPlatform', from: link?.platform ?? null, to: null },
          { field: 'externalKey', from: link?.label ?? null, to: null },
          { field: 'externalUrl', from: link?.url ?? null, to: null },
        ],
      });
    });
  }

  /**
   * Reads a task's issue now, as someone opens it, rather than waiting for the schedule: false when there is nothing to
   * read (no link, the demo's, the connection off) or it was read within the last seconds.
   */
  async refresh(taskId: string): Promise<boolean> {
    const link = await this.linkOf(taskId);
    return link ? this.issueTracking().refresh(link.id) : false;
  }

  /** The comments on a task's issue as last read, oldest first; none for a task that follows no issue. */
  async comments(taskId: string): Promise<readonly IssueCommentRecord[]> {
    const link = await this.linkOf(taskId);
    return link ? this.issueTracking().comments(link.id) : [];
  }

  /** What a change to an issue means for the task that follows it. */
  handler(): IssueLinkHandler {
    return {
      subjectType: TASK_SUBJECT,
      onChanged: (connection, link, issue) =>
        this.apply(connection, link, issue),
      onLost: (connection, link) => this.lost(connection, link),
      onComment: (connection, link, comment) =>
        this.commented(connection, link, comment),
      // The demo's tasks follow made-up records: what the story says of them is all there is.
      frozen: async (subjectIds) => {
        const demo = new Set(await demoTaskIds(this.database.connection()));
        return subjectIds.filter((id) => demo.has(id));
      },
    };
  }

  /** Brings a task to what its issue says, as the system: words, then status. */
  private async apply(
    connection: DatabaseConnection,
    link: IssueLinkRecord,
    issue: TrackedIssue,
  ): Promise<void> {
    const taskId = link.subjectId;
    const row = await connection
      .repository('tasks')
      .findOne({ filter: { id: taskId } });
    if (!row || row.source !== 'external') return;
    const changes: { field: string; from: unknown; to: unknown }[] = [];
    if (issue.title && issue.title !== str(row.title))
      changes.push({ field: 'title', from: str(row.title), to: issue.title });
    if (issue.body !== (row.description ?? null))
      changes.push({ field: 'description', from: null, to: null });
    if (changes.length) {
      const now = new Date();
      const saved = await updateTaskIf(
        connection,
        taskId,
        Number(row.lifecycleVersion),
        {
          ...(issue.title ? { title: issue.title } : {}),
          description: issue.body,
          updatedAt: now,
        },
      );
      // Someone changed its owner or due time just now: the next read brings this, as it compares the task itself.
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
    }
    const status = str(row.status);
    const transition =
      status === 'todo' && issue.closed
        ? 'complete'
        : status === 'done' && !issue.closed
          ? 'reopen'
          : null;
    if (transition)
      await this.runtime().fire(TASK_LIFECYCLE, taskId, transition, {
        actor: SYSTEM_ACTOR,
        requestId: `${link.platform}:${taskId}:${transition}:${issue.updatedAt.getTime()}`,
        transaction: connection,
      });
  }

  /**
   * Someone commented on the issue after the task followed it: an internal note on each open ticket the task is linked
   * to, in the commenter's words, saying where it was written. Nothing goes the other way.
   */
  private async commented(
    connection: DatabaseConnection,
    link: IssueLinkRecord,
    comment: IssueComment,
  ): Promise<void> {
    const tickets = await connection.query
      .selectFrom('ticketTaskLinks')
      .innerJoin('tickets', 'tickets.id', 'ticketTaskLinks.ticketId')
      .select('tickets.id as id')
      .where('ticketTaskLinks.taskId', '=', link.subjectId)
      .where('tickets.status', '!=', 'done')
      .execute();
    if (!tickets.length || !comment.body.trim()) return;
    const now = new Date();
    // When it was written, so a comment read minutes later still stands where it was said.
    const at = comment.createdAt < now ? comment.createdAt : now;
    for (const ticket of tickets) {
      const ticketId = str(ticket.id);
      await appendEntry(connection, {
        ticketId,
        at,
        type: 'note',
        actorType: 'system',
        actorId: null,
        content: comment.body.slice(0, 30000),
        action: 'issueComment',
        changes: [
          {
            field: 'issueComment',
            from: null,
            to: {
              platform: link.platform,
              label: link.label,
              url: comment.url ?? link.url,
              author: comment.author,
            },
          },
        ],
        customerVisible: false,
      });
      await connection.query
        .updateTable('tickets')
        .set({ updatedAt: now })
        .where('id', '=', ticketId)
        .execute();
    }
  }

  /** The issue is gone, or out of the token's reach: its owner hears once. */
  private async lost(
    connection: DatabaseConnection,
    link: IssueLinkRecord,
  ): Promise<void> {
    const taskId = link.subjectId;
    const row = await connection
      .repository('tasks')
      .findOne({ filter: { id: taskId } });
    if (!row) return;
    await noticeSafely(connection, `${link.platform}SyncFailed`, (savepoint) =>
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
  }
}
