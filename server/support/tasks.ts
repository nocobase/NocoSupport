// The tasks feature's domain operations and read models. Writes take the transaction they run in; status changes go
// through the lifecycle runtime. Every link, unlink and deletion is written to the timelines of the task and of the
// tickets involved, in the same transaction.

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';
import type {
  AvailableTransition,
  LifecycleRuntime,
} from '@nocobase/lifecycle';

import { TASK_LIFECYCLE, type TaskState } from '../lifecycles/tasks.js';
import { parseJson, sortableId, toDate } from './ticket-rows.js';
import {
  attachFiles,
  companyLogos,
  type CompanyLogoView,
  detachFiles,
  filesOf,
  type FileView,
} from './files.js';
import { noticeSafely } from './inbox.js';
import { taskEntryNotices } from './inbox-senders.js';
import {
  allocateNumber,
  appendEntry,
  byIds,
  substatusesById,
  ticketMerged,
  userNames,
  type Named,
  type SubstatusView,
} from './tickets.js';
import type { TicketState } from './values.js';

type Row = Record<string, unknown>;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';
const text = (value: unknown): string | null =>
  value === null || value === undefined ? null : str(value);
const iso = (value: unknown): string | null =>
  toDate(value)?.toISOString() ?? null;

/** How many linked tickets a list row names. */
const TICKETS_PER_ROW = 3;

export interface TicketRef {
  id: string;
  number: number;
  title: string;
}

const ticketRef = (row: Row): TicketRef => ({
  id: str(row.id),
  number: Number(row.number),
  title: str(row.title),
});
/**
 * What a ticket's timeline entry says about a task: its id and its title as text, since the ticket's timeline
 * outlives the task.
 */
function taskChanges(before: Row | null, after: Row | null) {
  return [
    {
      field: 'taskId',
      from: before ? str(before.id) : null,
      to: after ? str(after.id) : null,
    },
    {
      field: 'taskTitle',
      from: before ? str(before.title) : null,
      to: after ? str(after.title) : null,
    },
  ];
}

/** A task-related entry on a ticket's timeline; the ticket's `updatedAt` moves with it. */
async function ticketActivity(
  connection: DatabaseConnection,
  ticketId: string,
  at: Date,
  actorId: string,
  action: string,
  changes: readonly { field: string; from: unknown; to: unknown }[],
): Promise<void> {
  await appendEntry(connection, {
    ticketId,
    at,
    type: 'activity',
    actorType: 'person',
    actorId,
    action,
    changes,
  });
  await connection.query
    .updateTable('tickets')
    .set({ updatedAt: at })
    .where('id', '=', ticketId)
    .execute();
}

// Timeline.

export interface TaskEntryValues {
  taskId: string;
  at: Date;
  type: 'note' | 'activity';
  actorType: 'person' | 'system';
  actorId: string | null;
  content?: string | null;
  action?: string | null;
  changes?: readonly { field: string; from: unknown; to: unknown }[] | null;
  /** The writer's own unattached uploads to send with it: a refusal fails the whole write. */
  fileIds?: readonly string[];
}

export async function appendTaskEntry(
  connection: DatabaseConnection,
  entry: TaskEntryValues,
): Promise<Row> {
  const { record } = await connection.repository('taskEntries').createOne({
    values: {
      id: sortableId(),
      taskId: entry.taskId,
      at: entry.at,
      type: entry.type,
      actorType: entry.actorType,
      actorId: entry.actorId,
      content: entry.content ?? null,
      action: entry.action ?? null,
      changes: entry.changes ? entry.changes.map((c) => ({ ...c })) : null,
    },
  });
  if (entry.fileIds?.length)
    await attachFiles(connection, {
      fileIds: entry.fileIds,
      ownerType: 'taskEntry',
      ownerId: str(record.id),
      actorId: str(entry.actorId),
    });
  // Tells a new owner someone else chose; never fails the write.
  await noticeSafely(connection, 'taskEntry', (savepoint) =>
    taskEntryNotices(savepoint, { ...entry, id: str(record.id) }),
  );
  return record;
}

export interface TaskEntryView {
  id: string;
  taskId: string;
  at: string;
  type: string;
  actorType: string;
  actorId: string | null;
  actor: Named | null;
  content: string | null;
  action: string | null;
  changes: { field: string; from: unknown; to: unknown }[] | null;
  files: FileView[];
}

/** Task timeline entries with their actors, and the names of the people their changes mention. */
export async function taskEntryViews(
  connection: DatabaseConnection,
  rows: readonly Row[],
): Promise<{
  entries: TaskEntryView[];
  refs: {
    users: Record<string, { name: string }>;
    tickets: Record<string, TicketRef>;
  };
}> {
  const ids: unknown[] = [];
  const ticketIds: unknown[] = [];
  const parsed = rows.map((row) => {
    const changes = parseJson<{ field: string; from: unknown; to: unknown }[]>(
      row.changes,
    );
    if (row.actorType === 'person') ids.push(row.actorId);
    for (const change of changes ?? [])
      if (change.field === 'ownerId') ids.push(change.from, change.to);
      else if (change.field === 'ticketId')
        ticketIds.push(change.from, change.to);
    return { row, changes };
  });
  const [users, tickets, files] = await Promise.all([
    userNames(connection, ids),
    byIds(connection, 'tickets', ['id', 'number', 'title'], ticketIds),
    filesOf(
      connection,
      'taskEntry',
      rows.map((row) => str(row.id)),
    ),
  ]);
  return {
    entries: parsed.map(({ row, changes }) => {
      const actorId = text(row.actorId);
      return {
        id: str(row.id),
        taskId: str(row.taskId),
        at: iso(row.at) ?? '',
        type: str(row.type),
        actorType: str(row.actorType),
        actorId,
        actor:
          actorId && row.actorType === 'person'
            ? (users.get(actorId) ?? null)
            : null,
        content: text(row.content),
        action: text(row.action),
        changes,
        files: files.get(str(row.id)) ?? [],
      };
    }),
    refs: {
      users: Object.fromEntries(
        [...users].map(([id, user]) => [id, { name: user.name }]),
      ),
      tickets: Object.fromEntries(
        [...tickets].map(([id, ticket]) => [id, ticketRef(ticket)]),
      ),
    },
  };
}

// Writes.

export interface NewTask {
  title: string;
  description: string | null;
  ownerId: string;
  dueAt: Date | null;
  ticketIds: readonly string[];
  /** The creator's own unattached uploads its description was written with (`attachFiles`). */
  fileIds?: readonly string[];
}

/**
 * Writes fields of a task that are not its status, on the condition that nobody changed it since `version` was
 * read, and moves the version on so a transition decided on the old one is refused.
 */
export async function updateTaskIf(
  connection: DatabaseConnection,
  id: string,
  version: number,
  values: Record<string, unknown>,
): Promise<boolean> {
  const result = await connection.repository('tasks').updateMany({
    filter: { id, lifecycleVersion: version },
    values: { ...values, lifecycleVersion: version + 1 },
  });
  return result.updatedCount > 0;
}

/** Links a task and a ticket and says so on both timelines; nothing happens when they are linked already. */
export async function linkTask(
  connection: DatabaseConnection,
  ticket: Row,
  task: Row,
  actorId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const ticketId = str(ticket.id);
  const taskId = str(task.id);
  // A ticket merged into another is worked on there: a task is linked to that one.
  if (ticket.mergedIntoId) throw ticketMerged();
  const existing = await connection.query
    .selectFrom('ticketTaskLinks')
    .select('id')
    .where('ticketId', '=', ticketId)
    .where('taskId', '=', taskId)
    .executeTakeFirst();
  if (existing) return false;
  await connection.query
    .insertInto('ticketTaskLinks')
    .values({
      id: randomUUID(),
      ticketId,
      taskId,
      createdById: actorId,
      createdAt: now,
    })
    .execute();
  await ticketActivity(
    connection,
    ticketId,
    now,
    actorId,
    'taskLinked',
    taskChanges(null, task),
  );
  await appendTaskEntry(connection, {
    taskId,
    at: now,
    type: 'activity',
    actorType: 'person',
    actorId,
    action: 'ticketLinked',
    changes: [{ field: 'ticketId', from: null, to: ticketId }],
  });
  return true;
}

/** Unlinks a task from a ticket and says so on both timelines; false when they were not linked. */
export async function unlinkTask(
  connection: DatabaseConnection,
  ticket: Row,
  task: Row,
  actorId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const ticketId = str(ticket.id);
  const taskId = str(task.id);
  const result = await connection.query
    .deleteFrom('ticketTaskLinks')
    .where('ticketId', '=', ticketId)
    .where('taskId', '=', taskId)
    .execute();
  if (!Number(result.deletedCount ?? 0)) return false;
  await ticketActivity(
    connection,
    ticketId,
    now,
    actorId,
    'taskUnlinked',
    taskChanges(task, null),
  );
  await appendTaskEntry(connection, {
    taskId,
    at: now,
    type: 'activity',
    actorType: 'person',
    actorId,
    action: 'ticketUnlinked',
    changes: [{ field: 'ticketId', from: ticketId, to: null }],
  });
  return true;
}

/** Creates a task through the lifecycle, with its `created` entry and its links to `ticketIds`. */
/** The counter tasks' numbers come from (`supportCounters`). */
const TASK_NUMBER_COUNTER = 'taskNumber';

export async function createTask(
  connection: DatabaseConnection,
  runtime: LifecycleRuntime,
  input: NewTask,
  actorId: string,
  /** When it is created; now by default (the demo dataset dates its tasks). */
  now: Date = new Date(),
): Promise<{ id: string }> {
  const id = randomUUID();
  const number = await allocateNumber(connection, TASK_NUMBER_COUNTER);
  const { record } = await runtime.create(
    TASK_LIFECYCLE,
    {
      id,
      number,
      title: input.title,
      description: input.description,
      ownerId: input.ownerId,
      dueAt: input.dueAt,
      completedAt: null,
      createdById: actorId,
      createdAt: now,
      updatedAt: now,
    },
    { actor: { id: actorId }, transaction: connection },
  );
  if (input.fileIds?.length)
    await attachFiles(connection, {
      fileIds: input.fileIds,
      ownerType: 'task',
      ownerId: id,
      actorId,
    });
  await appendTaskEntry(connection, {
    taskId: id,
    at: now,
    type: 'activity',
    actorType: 'person',
    actorId,
    action: 'created',
    changes: [
      { field: 'status', from: null, to: 'todo' },
      { field: 'ownerId', from: null, to: input.ownerId },
      ...(input.dueAt
        ? [{ field: 'dueAt', from: null, to: input.dueAt.toISOString() }]
        : []),
    ],
  });
  if (input.ticketIds.length) {
    const tickets = await connection.query
      .selectFrom('tickets')
      .select(['id', 'number', 'title', 'mergedIntoId'])
      .where('id', 'in', [...input.ticketIds])
      .execute();
    for (const ticket of tickets)
      await linkTask(connection, ticket, record, actorId, now);
  }
  return { id };
}

/**
 * Deletes a task with its links and timeline. Each linked ticket keeps an entry naming the task by its title, since
 * the task is gone. The lifecycle's transition log keeps its history.
 */
export async function deleteTask(
  connection: DatabaseConnection,
  task: Row,
  actorId: string,
): Promise<void> {
  const taskId = str(task.id);
  const now = new Date();
  const links = await connection.query
    .selectFrom('ticketTaskLinks')
    .select('ticketId')
    .where('taskId', '=', taskId)
    .execute();
  for (const link of links)
    await ticketActivity(
      connection,
      str(link.ticketId),
      now,
      actorId,
      'taskDeleted',
      taskChanges(task, null),
    );
  await connection.query
    .deleteFrom('ticketTaskLinks')
    .where('taskId', '=', taskId)
    .execute();
  // Its comments' files, as its description's below, go back to their uploaders, to expire.
  const entries = await connection.query
    .selectFrom('taskEntries')
    .select('id')
    .where('taskId', '=', taskId)
    .execute();
  for (const entry of entries)
    await detachFiles(connection, 'taskEntry', str(entry.id), []);
  await connection.query
    .deleteFrom('taskEntries')
    .where('taskId', '=', taskId)
    .execute();
  // The issue it followed goes on without it, and so do its comments as they were read.
  const followed = await connection.query
    .selectFrom('issueLinks')
    .select('id')
    .where('subjectType', '=', 'task')
    .where('subjectId', '=', taskId)
    .execute();
  if (followed.length)
    await connection.query
      .deleteFrom('issueComments')
      .where(
        'linkId',
        'in',
        followed.map((link) => String(link.id)),
      )
      .execute();
  await connection.query
    .deleteFrom('issueLinks')
    .where('subjectType', '=', 'task')
    .where('subjectId', '=', taskId)
    .execute();
  // Its description's files go back to their uploaders, to expire: nothing is left to reach them through.
  await detachFiles(connection, 'task', taskId, []);
  await connection.repository('tasks').deleteOne({ filter: { id: taskId } });
}

// Read models.

export interface TaskSummaryView {
  id: string;
  /** Shown as `T-<number>`. */
  number: number;
  title: string;
  status: TaskState;
  ownerId: string;
  owner: Named | null;
  dueAt: string | null;
  /** Still to do and past its due time. */
  overdue: boolean;
  ticketCount: number;
  /** The first linked tickets, in link order. */
  tickets: TicketRef[];
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Where the task lives when it is not ours: its title, description and status follow that record. */
  external: TaskExternalView | null;
}

export interface TaskExternalView {
  platform: string;
  /** As the platform writes it: `Owner/Repo#12` on GitHub, `ENG-123` on Linear. The row keeps its own key. */
  key: string;
  /** An issue, or a pull request. */
  kind: 'issue' | 'pull';
  url: string;
  syncStatus: 'synced' | 'failed';
  /** Why the last read failed. */
  syncError: string | null;
  syncedAt: string | null;
  /** Who the issue is assigned to there, as the platform names them. */
  assignee: string | null;
}

/**
 * Each external task's record, by task id, from the issue it follows (`issueLinks`, which
 * `@nocobase/app-plugin-issue-tracking` keeps): the issue as last read, and how that read went. Support keeps one link
 * per task; a task of our own has none.
 */
export async function taskExternals(
  connection: DatabaseConnection,
  taskIds: readonly string[],
): Promise<Map<string, TaskExternalView>> {
  const result = new Map<string, TaskExternalView>();
  if (!taskIds.length) return result;
  const rows = await connection.query
    .selectFrom('issueLinks')
    .selectAll()
    .where('subjectType', '=', 'task')
    .where('subjectId', 'in', [...new Set(taskIds)])
    .orderBy('createdAt', 'asc')
    .execute();
  for (const row of rows as Row[]) {
    const taskId = str(row.subjectId);
    if (result.has(taskId)) continue;
    result.set(taskId, {
      platform: str(row.platform),
      key: str(row.label),
      kind: row.kind === 'pull' ? 'pull' : 'issue',
      url: str(row.url),
      syncStatus: row.syncStatus === 'failed' ? 'failed' : 'synced',
      syncError: row.syncError ? str(row.syncError) : null,
      syncedAt: iso(row.syncedAt),
      assignee: row.assignee ? str(row.assignee) : null,
    });
  }
  return result;
}

/** Each task's links, by task id, in link order. */
async function linksOf(
  connection: DatabaseConnection,
  taskIds: readonly string[],
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  if (!taskIds.length) return result;
  const rows = await connection.query
    .selectFrom('ticketTaskLinks')
    .select(['taskId', 'ticketId', 'createdAt'])
    .where('taskId', 'in', [...taskIds])
    .orderBy('createdAt', 'asc')
    .orderBy('id', 'asc')
    .execute();
  for (const row of rows) {
    const list = result.get(str(row.taskId)) ?? [];
    list.push(str(row.ticketId));
    result.set(str(row.taskId), list);
  }
  return result;
}

/** List rows, with a fixed number of queries whatever the page size. */
export async function taskSummaries(
  connection: DatabaseConnection,
  rows: readonly Row[],
  now: Date = new Date(),
): Promise<TaskSummaryView[]> {
  const ids = rows.map((row) => str(row.id));
  const links = await linksOf(connection, ids);
  const shown = [...links.values()].flatMap((list) =>
    list.slice(0, TICKETS_PER_ROW),
  );
  const [owners, tickets, externals] = await Promise.all([
    userNames(
      connection,
      rows.map((row) => row.ownerId),
    ),
    byIds(connection, 'tickets', ['id', 'number', 'title'], shown),
    taskExternals(
      connection,
      rows.filter((row) => row.source === 'external').map((row) => str(row.id)),
    ),
  ]);
  return rows.map((row) => {
    const id = str(row.id);
    const linked = links.get(id) ?? [];
    const dueAt = toDate(row.dueAt);
    const status = str(row.status) as TaskState;
    return {
      id,
      number: Number(row.number),
      title: str(row.title),
      status,
      ownerId: str(row.ownerId),
      owner: owners.get(str(row.ownerId)) ?? null,
      dueAt: dueAt?.toISOString() ?? null,
      overdue: status === 'todo' && dueAt !== null && dueAt < now,
      ticketCount: linked.length,
      tickets: linked.slice(0, TICKETS_PER_ROW).flatMap((ticketId) => {
        const ticket = tickets.get(ticketId);
        return ticket ? [ticketRef(ticket)] : [];
      }),
      completedAt: iso(row.completedAt),
      createdAt: iso(row.createdAt) ?? '',
      updatedAt: iso(row.updatedAt) ?? '',
      external: row.source === 'external' ? (externals.get(id) ?? null) : null,
    };
  });
}

export interface LinkedTicketView extends TicketRef {
  status: TicketState;
  substatus: SubstatusView | null;
  ownerId: string | null;
  /** When the ticket last changed, as the tickets lists sort by. */
  updatedAt: string;
  /** As a ticket row shows it: its short name where space is tight, and its logo. */
  company:
    (Named & { shortName: string | null; logo: CompanyLogoView | null }) | null;
}

/** Every ticket a task is linked to, in link order. */
export async function linkedTickets(
  connection: DatabaseConnection,
  taskId: string,
): Promise<LinkedTicketView[]> {
  const links = (await linksOf(connection, [taskId])).get(taskId) ?? [];
  const tickets = await byIds(
    connection,
    'tickets',
    [
      'id',
      'number',
      'title',
      'status',
      'substatusId',
      'ownerId',
      'companyId',
      'updatedAt',
    ],
    links,
  );
  const rows = links.flatMap((id) => {
    const ticket = tickets.get(id);
    return ticket ? [ticket] : [];
  });
  const [substatuses, companies] = await Promise.all([
    substatusesById(
      connection,
      rows.map((row) => row.substatusId),
    ),
    byIds(
      connection,
      'companies',
      ['id', 'name', 'shortName', 'logoFileId'],
      rows.map((row) => row.companyId),
    ),
  ]);
  const logos = await companyLogos(connection, [...companies.values()]);
  return rows.map((row) => {
    const company = companies.get(str(row.companyId));
    return {
      ...ticketRef(row),
      status: str(row.status) as TicketState,
      substatus: substatuses.get(str(row.substatusId)) ?? null,
      ownerId: text(row.ownerId),
      updatedAt: iso(row.updatedAt) ?? '',
      company: company
        ? {
            id: str(company.id),
            name: str(company.name),
            shortName: text(company.shortName),
            logo: logos.get(str(company.id)) ?? null,
          }
        : null,
    };
  });
}

export interface TaskDetailExtras {
  can: { handle: boolean; delete: boolean };
  available: readonly AvailableTransition[];
}

export async function taskDetail(
  connection: DatabaseConnection,
  row: Row,
  extras: TaskDetailExtras,
  now: Date = new Date(),
) {
  const [summary] = await taskSummaries(connection, [row], now);
  const createdById = text(row.createdById);
  const [tickets, people, files] = await Promise.all([
    linkedTickets(connection, str(row.id)),
    userNames(connection, [createdById]),
    filesOf(connection, 'task', [str(row.id)]),
  ]);
  return {
    ...summary,
    description: text(row.description),
    descriptionFiles: files.get(str(row.id)) ?? [],
    createdById,
    createdBy: createdById ? (people.get(createdById) ?? null) : null,
    statusChangedAt: iso(row.statusChangedAt) ?? '',
    version: Number(row.lifecycleVersion ?? 0),
    tickets,
    available: [...extras.available],
    can: extras.can,
  };
}

export type TaskDetailView = Awaited<ReturnType<typeof taskDetail>>;
