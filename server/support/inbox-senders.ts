// Who the inbox tells about what. Each sender turns one business fact into notices for the people it concerns,
// leaving out whoever caused it, and records them in the caller's transaction (`recordNotices`), so they are sent
// once it commits. The time-based reminders are found, and the reminders that no longer hold are settled, by
// `sweepReminders`, which the scheduled task runs.

import type { DatabaseConnection } from '@nocobase/db';

import {
  approvalLabel,
  excerpt,
  nameOf,
  recordNotices,
  refreshInboxes,
  settleNotices,
  ticketLabel,
  type NoticeFact,
  type NoticeJson,
} from './inbox.js';
import { slaView } from './sla.js';
import { activeUsers } from './tickets.js';
import {
  parseJson,
  slaPolicyOfRow,
  slaRecordOf,
  toDate,
} from './ticket-rows.js';
import {
  MIN_REMIND_AFTER_DAYS,
  WAITING_CUSTOMER_SUBSTATUS,
} from '../lifecycles/tickets.js';
import { ticketParametersOf } from './presets.js';
import { readSetting } from './settings.js';
import { addDays, localDate, serviceTermStatus } from './values.js';

type Change = {
  readonly field: string;
  readonly from: unknown;
  readonly to: unknown;
};

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';
/** A `date` column as `YYYY-MM-DD`, whichever way the dialect hands it back. */
const dayOf = (value: unknown): string =>
  value instanceof Date
    ? value.toISOString().slice(0, 10)
    : str(value).slice(0, 10);
const person = (named: { id: string; name: string } | null): NoticeJson =>
  named ? { id: named.id, name: named.name } : null;

/** The person a change of `ownerId` hands the record to, when that is someone. */
function newOwner(
  changes: readonly Change[] | null | undefined,
): string | null {
  const change = changes?.find((entry) => entry.field === 'ownerId');
  return change && typeof change.to === 'string' && change.to
    ? change.to
    : null;
}

/** The assignment rule an `assigned` activity names, as text. */
function ruleOf(changes: readonly Change[] | null | undefined): NoticeJson {
  const id = changes?.find((c) => c.field === 'assignmentRuleId')?.to;
  const name = changes?.find((c) => c.field === 'assignmentRuleName')?.to;
  return typeof id === 'string'
    ? { id, name: typeof name === 'string' ? name : '' }
    : null;
}

// Where each item opens: the object's page as the recipient reaches it.
export const myTicketPath = (ticketId: string): string =>
  `/my-tickets/${ticketId}`;
export const allTicketsPath = (ticketId: string): string =>
  `/tickets/everything/${ticketId}`;
export const taskPath = (taskId: string): string =>
  `/my-tickets/tasks/${taskId}`;
export const myApprovalPath = (approvalId: string): string =>
  `/approvals/mine/${approvalId}`;
export const approverApprovalPath = (approvalId: string): string =>
  `/approvals/approver/${approvalId}`;
export const companyServicesPath = (companyId: string): string =>
  `/companies/${companyId}/services`;

// Tickets.

export interface TicketEntryFact {
  readonly id: string;
  readonly ticketId: string;
  readonly type: string;
  readonly actorType: string;
  readonly actorId: string | null;
  readonly content?: string | null;
  readonly action?: string | null;
  readonly changes?: readonly Change[] | null;
  /** How many files came with it. */
  readonly fileCount?: number;
}

/**
 * What a ticket timeline entry tells: an owner someone else chose, a person or an assignment rule
 * (`ticketAssigned`, `actor` null for a rule), and a customer's message to the owner and the participants, except
 * whoever recorded it (`ticketCustomerMessage`, one item per message).
 */
export async function ticketEntryNotices(
  connection: DatabaseConnection,
  entry: TicketEntryFact,
): Promise<void> {
  const owner =
    entry.type === 'activity' &&
    (entry.action === 'assigned' || entry.action === 'created')
      ? newOwner(entry.changes)
      : null;
  const customer = entry.type === 'customerMessage';
  if (!customer && (!owner || owner === entry.actorId)) return;
  const ticket = await connection.query
    .selectFrom('tickets')
    .select(['id', 'number', 'title', 'ownerId', 'contactId'])
    .where('id', '=', entry.ticketId)
    .executeTakeFirst();
  if (!ticket) return;
  const label = ticketLabel(ticket.number);
  const subject = { type: 'ticket' as const, id: str(ticket.id), label };
  const ticketData = {
    id: str(ticket.id),
    number: Number(ticket.number),
    title: str(ticket.title),
  };
  const staffActor =
    entry.actorType === 'person'
      ? await nameOf(connection, entry.actorId)
      : null;
  const facts: NoticeFact[] = [];
  if (owner)
    facts.push({
      key: `ticketAssigned:${entry.id}`,
      userId: owner,
      type: 'ticketAssigned',
      subject,
      // `rule`: the assignment rule that chose, by its name then, when a rule did (`actor` is null).
      data: {
        actor: person(staffActor),
        ticket: ticketData,
        rule: ruleOf(entry.changes),
      },
      targetPath: myTicketPath(ticketData.id),
      params: {
        label,
        title: ticketData.title,
        actor: staffActor?.name ?? '',
      },
    });
  if (customer) {
    const participants = await connection.query
      .selectFrom('ticketParticipants')
      .select('userId')
      .where('ticketId', '=', entry.ticketId)
      .execute();
    const contact = ticket.contactId
      ? await connection.query
          .selectFrom('contacts')
          .select(['id', 'name'])
          .where('id', '=', str(ticket.contactId))
          .executeTakeFirst()
      : undefined;
    const text = excerpt(entry.content);
    const ownerId = str(ticket.ownerId);
    const recipients = new Map<string, 'owner' | 'participant'>();
    if (ownerId) recipients.set(ownerId, 'owner');
    for (const row of participants)
      if (!recipients.has(str(row.userId)))
        recipients.set(str(row.userId), 'participant');
    for (const [userId, role] of recipients)
      facts.push({
        key: `ticketCustomerMessage:${entry.id}:${userId}`,
        userId,
        type: 'ticketCustomerMessage',
        subject,
        data: {
          ticket: ticketData,
          customer: contact
            ? { id: str(contact.id), name: str(contact.name) }
            : null,
          excerpt: text,
          fileCount: entry.fileCount ?? 0,
          role,
          entryId: entry.id,
          // A colleague who wrote down what the customer said; null when the customer wrote in the portal.
          recordedBy: person(staffActor),
        },
        targetPath:
          role === 'owner'
            ? myTicketPath(ticketData.id)
            : allTicketsPath(ticketData.id),
        params: {
          label,
          title: ticketData.title,
          excerpt: text || ticketData.title,
          customer: contact ? str(contact.name) : '',
        },
      });
  }
  await recordNotices(connection, facts, [entry.actorId]);
}

// Tasks.

export interface TaskEntryFact {
  readonly id: string;
  readonly taskId: string;
  readonly type: string;
  readonly actorId: string | null;
  readonly action?: string | null;
  readonly changes?: readonly Change[] | null;
  readonly content?: string | null;
}

/** A mention as the rich text editor writes it: `[@Name](mention://user/<id>)`. */
const MENTION = /\[@[^\]\n]*\]\(mention:\/\/user\/([^)\s]+)\)/gu;

/** The people a comment mentions, each once, at most twenty. */
export function mentionedUserIds(content: string | null | undefined): string[] {
  const ids = new Set<string>();
  for (const match of (content ?? '').matchAll(MENTION)) {
    try {
      ids.add(decodeURIComponent(match[1]));
    } catch {
      // A malformed id names no one.
    }
  }
  return [...ids].slice(0, 20);
}

/**
 * A task someone else made a person the owner of, on creation or by changing the owner (`taskAssigned`); and the
 * colleagues a comment on it mentions (`taskMentioned`): enabled staff only, never the writer.
 */
export async function taskEntryNotices(
  connection: DatabaseConnection,
  entry: TaskEntryFact,
): Promise<void> {
  if (entry.type === 'note') {
    await taskMentionNotices(connection, entry);
    return;
  }
  if (
    entry.type !== 'activity' ||
    (entry.action !== 'created' && entry.action !== 'ownerChanged')
  )
    return;
  const owner = newOwner(entry.changes);
  if (!owner || owner === entry.actorId) return;
  const task = await connection.query
    .selectFrom('tasks')
    .select(['id', 'title'])
    .where('id', '=', entry.taskId)
    .executeTakeFirst();
  if (!task) return;
  const actor = await nameOf(connection, entry.actorId);
  await recordNotices(
    connection,
    [
      {
        key: `taskAssigned:${entry.id}`,
        userId: owner,
        type: 'taskAssigned',
        // The card's title already names the task.
        subject: { type: 'task', id: str(task.id), label: null },
        data: {
          actor: person(actor),
          task: { id: str(task.id), title: str(task.title) },
        },
        targetPath: taskPath(str(task.id)),
        params: {
          label: str(task.title),
          title: str(task.title),
          actor: actor?.name ?? '',
        },
      },
    ],
    [entry.actorId],
  );
}

async function taskMentionNotices(
  connection: DatabaseConnection,
  entry: TaskEntryFact,
): Promise<void> {
  const mentioned = mentionedUserIds(entry.content).filter(
    (id) => id !== entry.actorId,
  );
  if (!mentioned.length) return;
  const staff = await activeUsers(connection, mentioned);
  const recipients = mentioned.filter((id) => staff.has(id));
  if (!recipients.length) return;
  const task = await connection.query
    .selectFrom('tasks')
    .select(['id', 'title'])
    .where('id', '=', entry.taskId)
    .executeTakeFirst();
  if (!task) return;
  const actor = await nameOf(connection, entry.actorId);
  await recordNotices(
    connection,
    recipients.map((userId) => ({
      key: `taskMentioned:${entry.id}:${userId}`,
      userId,
      type: 'taskMentioned' as const,
      subject: { type: 'task' as const, id: str(task.id), label: null },
      data: {
        actor: person(actor),
        task: { id: str(task.id), title: str(task.title) },
      },
      targetPath: taskPath(str(task.id)),
      params: {
        label: str(task.title),
        title: str(task.title),
        actor: actor?.name ?? '',
      },
    })),
    [entry.actorId],
  );
}

// Approvals.

export type ApprovalFact = 'submitted' | 'approved' | 'rejected' | 'withdrawn';

export interface ApprovalFactRecord {
  readonly id: string | number;
  readonly number: number;
  readonly itemId: string;
  readonly applicantId: string;
  readonly approverId?: string | null;
  readonly decisionComment?: string | null;
}

/**
 * An approval submitted is told to its approver (`approvalRequested`), who opens it among those assigned to them; once
 * it is decided or withdrawn that notification no longer holds and shows settled. A decision is told to the applicant
 * (`approvalDecided`). The approver's count of approvals is told to refresh either way.
 */
export async function approvalNotices(
  connection: DatabaseConnection,
  record: ApprovalFactRecord,
  fact: ApprovalFact,
  actorId: string | null,
): Promise<void> {
  refreshInboxes(connection, [record.approverId]);
  if (fact === 'submitted') {
    await approvalRequestNotice(connection, record, actorId);
    return;
  }
  await settleApprovalRequests(connection, String(record.id));
  if (fact !== 'approved' && fact !== 'rejected') return;
  const id = String(record.id);
  const [item, approver] = await Promise.all([
    connection.query
      .selectFrom('approvalItems')
      .select(['id', 'key', 'name'])
      .where('id', '=', record.itemId)
      .executeTakeFirst(),
    nameOf(connection, actorId),
  ]);
  const label = approvalLabel(record.number);
  const itemRef = item
    ? {
        id: str(item.id),
        key: str(item.key),
        name: typeof item.name === 'string' ? item.name : null,
      }
    : null;
  await recordNotices(
    connection,
    [
      {
        key: `approvalDecided:${id}`,
        userId: record.applicantId,
        type: 'approvalDecided',
        subject: { type: 'approval', id, label },
        data: {
          approval: { id, number: record.number, item: itemRef },
          outcome: fact,
          approver: person(approver),
          comment: record.decisionComment ?? null,
        },
        targetPath: myApprovalPath(id),
        params: {
          label,
          outcome: `@outcomes.${fact}`,
          item: itemRef
            ? (itemRef.name ?? `@approvalItems.${itemRef.key}`)
            : '',
          actor: approver?.name ?? '',
          comment: record.decisionComment ?? '',
        },
      },
    ],
    [actorId],
  );
}

/** The approver is asked to decide: one notification for each submission, as an approval withdrawn may be sent again. */
async function approvalRequestNotice(
  connection: DatabaseConnection,
  record: ApprovalFactRecord,
  actorId: string | null,
): Promise<void> {
  if (!record.approverId) return;
  const id = String(record.id);
  const [item, applicant] = await Promise.all([
    connection.query
      .selectFrom('approvalItems')
      .select(['id', 'key', 'name'])
      .where('id', '=', record.itemId)
      .executeTakeFirst(),
    nameOf(connection, record.applicantId),
  ]);
  const label = approvalLabel(record.number);
  const itemRef = item
    ? {
        id: str(item.id),
        key: str(item.key),
        name: typeof item.name === 'string' ? item.name : null,
      }
    : null;
  await recordNotices(
    connection,
    [
      {
        key: `approvalRequested:${id}:${new Date().toISOString()}`,
        userId: record.approverId,
        type: 'approvalRequested',
        subject: { type: 'approval', id, label },
        data: {
          approval: { id, number: record.number, item: itemRef },
          applicant: person(applicant),
        },
        targetPath: approverApprovalPath(id),
        params: {
          label,
          item: itemRef
            ? (itemRef.name ?? `@approvalItems.${itemRef.key}`)
            : '',
          actor: applicant?.name ?? '',
        },
      },
    ],
    [actorId],
  );
}

/** The requests to decide an approval that still stand, settled: it was decided or withdrawn. */
export async function settleApprovalRequests(
  connection: DatabaseConnection,
  approvalId: string,
): Promise<void> {
  const open = await connection.query
    .selectFrom('supportNotices')
    .select(['id', 'userId'])
    .where('type', '=', 'approvalRequested')
    .where('subjectType', '=', 'approval')
    .where('subjectId', '=', approvalId)
    .where('resolvedAt', 'is', null)
    .execute();
  await settleNotices(
    connection,
    open.map((row) => ({ id: str(row.id), userId: str(row.userId) })),
  );
}

/**
 * A comment on an approval is told to its applicant and its approver, other than whoever wrote it: each opens it where
 * they reach it, the applicant among their own and the approver among those assigned to them.
 */
export async function approvalCommentNotices(
  connection: DatabaseConnection,
  fact: {
    readonly approvalId: string;
    readonly commentId: string;
    readonly authorId: string;
    readonly content: string;
  },
): Promise<void> {
  const approval = await connection.query
    .selectFrom('approvals')
    .select(['id', 'number', 'itemId', 'applicantId', 'approverId'])
    .where('id', '=', fact.approvalId)
    .executeTakeFirst();
  if (!approval) return;
  const id = str(approval.id);
  const paths = new Map<string, string>();
  if (approval.approverId)
    paths.set(str(approval.approverId), approverApprovalPath(id));
  paths.set(str(approval.applicantId), myApprovalPath(id));
  paths.delete(fact.authorId);
  const staff = await activeUsers(connection, [...paths.keys()]);
  const recipients = [...paths.keys()].filter((userId) => staff.has(userId));
  if (!recipients.length) return;
  const [item, author] = await Promise.all([
    connection.query
      .selectFrom('approvalItems')
      .select(['id', 'key', 'name'])
      .where('id', '=', approval.itemId)
      .executeTakeFirst(),
    nameOf(connection, fact.authorId),
  ]);
  const number = Number(approval.number);
  const label = approvalLabel(number);
  const itemRef = item
    ? {
        id: str(item.id),
        key: str(item.key),
        name: typeof item.name === 'string' ? item.name : null,
      }
    : null;
  // What was said, as one short line: the item keeps the whole comment on the approval.
  const excerpt = fact.content.replace(/\s+/gu, ' ').trim().slice(0, 200);
  await recordNotices(
    connection,
    recipients.map((userId) => ({
      key: `approvalCommented:${fact.commentId}:${userId}`,
      userId,
      type: 'approvalCommented' as const,
      subject: { type: 'approval' as const, id, label },
      data: {
        approval: { id, number, item: itemRef },
        actor: person(author),
        comment: excerpt,
      },
      targetPath: paths.get(userId) ?? myApprovalPath(id),
      params: {
        label,
        item: itemRef ? (itemRef.name ?? `@approvalItems.${itemRef.key}`) : '',
        actor: author?.name ?? '',
        comment: excerpt,
      },
    })),
    [fact.authorId],
  );
}

// Reminders.

const TIMERS = ['firstResponse', 'nextResponse', 'resolution'] as const;
type Timer = (typeof TIMERS)[number];
/** A due time further back than this is not announced when the reminders first see it. */
const LOOKBACK_MS = 24 * 3600_000;
const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;

export interface SweepResult {
  readonly slaWarnings: number;
  readonly slaBreaches: number;
  readonly tasksDueSoon: number;
  readonly servicesExpiring: number;
  readonly customerSilent: number;
  /** Reminders sent earlier that no longer hold, now shown settled. */
  readonly settled: number;
}

/**
 * Finds what is due and records it, once per fact: a ticket owner's SLA timer entering its warning period or going
 * past its due time (once per timer per due time, so a recomputed due time is a new fact), a task owner's open task
 * due within 24 hours (once per due time), and a company owner's service entering its last 30 days (once per term).
 * Then settles the earlier reminders that no longer hold.
 */
export async function sweepReminders(
  connection: DatabaseConnection,
  now: Date = new Date(),
): Promise<SweepResult> {
  const facts: NoticeFact[] = [];
  let slaWarnings = 0;
  let slaBreaches = 0;
  // The administrators' presets, read on every sweep: a change applies from the next one.
  const settings = await readSetting(connection, 'reminders');
  const reminders = settings.values;

  const tickets = await connection.query
    .selectFrom('tickets')
    .selectAll()
    .where('status', '!=', 'done')
    .where('ownerId', 'is not', null)
    .where('slaWarnAt', 'is not', null)
    .where('slaWarnAt', '<=', now)
    .orderBy('slaWarnAt', 'asc')
    .limit(1000)
    .execute();
  for (const row of tickets) {
    const view = slaView(slaPolicyOfRow(row), slaRecordOf(row), now);
    for (const timer of TIMERS) {
      const state = view.timers[timer];
      if (state.at !== null || !state.dueAt) continue;
      if (state.state !== 'warning' && state.state !== 'breached') continue;
      const due = new Date(state.dueAt);
      if (now.getTime() - due.getTime() > LOOKBACK_MS) continue;
      const type =
        state.state === 'warning' ? 'ticketSlaWarning' : 'ticketSlaBreached';
      if (type === 'ticketSlaWarning') slaWarnings += 1;
      else slaBreaches += 1;
      const label = ticketLabel(row.number);
      facts.push({
        // Per recipient too: a new owner gets their own reminder while it still holds.
        key: `${type}:${str(row.id)}:${timer}:${state.dueAt}:${str(row.ownerId)}`,
        userId: str(row.ownerId),
        type,
        subject: { type: 'ticket', id: str(row.id), label },
        data: {
          ticket: {
            id: str(row.id),
            number: Number(row.number),
            title: str(row.title),
          },
          timer,
          dueAt: state.dueAt,
        },
        targetPath: myTicketPath(str(row.id)),
        params: { label, title: str(row.title), timer: `@timers.${timer}` },
      });
    }
  }

  const tasks = await connection.query
    .selectFrom('tasks')
    .select(['id', 'title', 'ownerId', 'dueAt'])
    .where('status', '=', 'todo')
    .where('dueAt', 'is not', null)
    .where('dueAt', '>', now)
    .where(
      'dueAt',
      '<=',
      new Date(now.getTime() + reminders.taskDueSoonHours * HOUR_MS),
    )
    .limit(1000)
    .execute();
  for (const task of tasks) {
    const dueAt = toDate(task.dueAt)?.toISOString();
    if (!dueAt) continue;
    facts.push({
      key: `taskDueSoon:${str(task.id)}:${dueAt}:${str(task.ownerId)}`,
      userId: str(task.ownerId),
      type: 'taskDueSoon',
      // The card's title already names the task.
      subject: { type: 'task', id: str(task.id), label: null },
      data: { task: { id: str(task.id), title: str(task.title) }, dueAt },
      targetPath: taskPath(str(task.id)),
      params: { label: str(task.title), title: str(task.title) },
    });
  }

  const today = localDate(now);
  const terms = await connection.query
    .selectFrom('companyServices')
    .select(['id', 'companyId', 'serviceId', 'startDate', 'endDate'])
    .where('endDate', '>=', today)
    .where('endDate', '<=', addDays(today, reminders.serviceExpiringDays))
    .limit(1000)
    .execute();
  const expiring = terms.filter(
    (term) =>
      serviceTermStatus(
        { startDate: dayOf(term.startDate), endDate: dayOf(term.endDate) },
        today,
        reminders.serviceExpiringDays,
      ) === 'expiring',
  );
  if (expiring.length) {
    const [companies, services] = await Promise.all([
      connection.query
        .selectFrom('companies')
        .select(['id', 'name', 'ownerId'])
        .where('id', 'in', [
          ...new Set(expiring.map((term) => str(term.companyId))),
        ])
        .execute(),
      connection.query
        .selectFrom('services')
        .select(['id', 'name'])
        .where('id', 'in', [
          ...new Set(expiring.map((term) => str(term.serviceId))),
        ])
        .execute(),
    ]);
    const companyById = new Map(companies.map((row) => [str(row.id), row]));
    const serviceById = new Map(services.map((row) => [str(row.id), row]));
    for (const term of expiring) {
      const company = companyById.get(str(term.companyId));
      const service = serviceById.get(str(term.serviceId));
      if (!company?.ownerId) continue;
      const endsOn = dayOf(term.endDate);
      facts.push({
        key: `serviceExpiring:${str(term.id)}:${endsOn}:${str(company.ownerId)}`,
        userId: str(company.ownerId),
        type: 'serviceExpiring',
        // The card's title already names the company.
        subject: { type: 'company', id: str(company.id), label: null },
        data: {
          company: { id: str(company.id), name: str(company.name) },
          service: service
            ? { id: str(service.id), name: str(service.name) }
            : null,
          companyServiceId: str(term.id),
          startsOn: dayOf(term.startDate),
          endsOn,
        },
        targetPath: companyServicesPath(str(company.id)),
        params: {
          label: str(company.name),
          company: str(company.name),
          service: service ? str(service.name) : '',
          endDate: endsOn,
        },
      });
    }
  }

  // Tickets waiting for the customer for `remindAfterDays` calendar days since their last status or sub-status
  // change: once per wait and owner. The switch and the days are each ticket's own, as it was created with them,
  // the same ones `autoClose` closes it by; a ticket is looked at from the fewest days the setting allows.
  let customerSilent = 0;
  {
    const waiting = await connection.query
      .selectFrom('tickets')
      .innerJoin(
        'ticketSubstatuses',
        'ticketSubstatuses.id',
        'tickets.substatusId',
      )
      .select([
        'tickets.id as id',
        'tickets.number as number',
        'tickets.title as title',
        'tickets.ownerId as ownerId',
        'tickets.statusChangedAt as statusChangedAt',
      ])
      .where('tickets.status', '=', 'paused')
      .where('ticketSubstatuses.key', '=', WAITING_CUSTOMER_SUBSTATUS)
      .where('tickets.ownerId', 'is not', null)
      .where(
        'tickets.statusChangedAt',
        '<=',
        new Date(now.getTime() - MIN_REMIND_AFTER_DAYS * DAY_MS),
      )
      .limit(1000)
      .execute();
    const frozen = await ticketParametersOf(waiting.map((row) => str(row.id)));
    for (const row of waiting) {
      const since = toDate(row.statusChangedAt);
      const parameters = frozen.get(str(row.id));
      if (!since || !parameters?.waitingCustomerEnabled) continue;
      if (since.getTime() > now.getTime() - parameters.remindAfterDays * DAY_MS)
        continue;
      customerSilent += 1;
      const label = ticketLabel(row.number);
      const days = Math.floor((now.getTime() - since.getTime()) / DAY_MS);
      facts.push({
        key: `ticketCustomerSilent:${str(row.id)}:${since.toISOString()}:${str(row.ownerId)}`,
        userId: str(row.ownerId),
        type: 'ticketCustomerSilent',
        subject: { type: 'ticket', id: str(row.id), label },
        data: {
          ticket: {
            id: str(row.id),
            number: Number(row.number),
            title: str(row.title),
          },
          waitingSince: since.toISOString(),
          days,
          // When `autoClose` will close it, by the ticket's own parameters.
          closeAt: new Date(
            since.getTime() + parameters.closeAfterDays * DAY_MS,
          ).toISOString(),
        },
        targetPath: myTicketPath(str(row.id)),
        params: { label, title: str(row.title), days },
      });
    }
  }

  await recordNotices(connection, facts);
  await reopenReminders(connection, facts);
  const settled = await settleReminders(connection, now, today);
  return {
    slaWarnings,
    slaBreaches,
    tasksDueSoon: tasks.length,
    servicesExpiring: expiring.length,
    customerSilent,
    settled,
  };
}

/**
 * A reminder settled earlier that holds again, such as when the ticket comes back to the person it was first given to:
 * current again, rather than told twice.
 */
async function reopenReminders(
  connection: DatabaseConnection,
  facts: readonly NoticeFact[],
): Promise<void> {
  if (!facts.length) return;
  const keys = facts.map((fact) => fact.key);
  const rows = await connection.query
    .selectFrom('supportNotices')
    .select(['id', 'userId'])
    .where('factKey', 'in', keys)
    .where('resolvedAt', 'is not', null)
    .execute();
  if (!rows.length) return;
  await connection.query
    .updateTable('supportNotices')
    .set({ resolvedAt: null, updatedAt: new Date() })
    .where(
      'id',
      'in',
      rows.map((row) => str(row.id)),
    )
    .execute();
  refreshInboxes(
    connection,
    rows.map((row) => str(row.userId)),
  );
}

/**
 * The reminders that no longer hold: the recipient no longer owns the ticket, task or company; an SLA timer met, stopped or given another due time; a task done, cancelled,
 * deleted or re-dated; a service term renewed (its end moved, a later term of the same service added) or removed.
 */
async function settleReminders(
  connection: DatabaseConnection,
  now: Date,
  today: string,
): Promise<number> {
  const open = await connection.query
    .selectFrom('supportNotices')
    .select(['id', 'userId', 'type', 'subjectId', 'data'])
    .where('type', 'in', [
      'ticketSlaWarning',
      'ticketSlaBreached',
      'ticketCustomerSilent',
      'taskDueSoon',
      'serviceExpiring',
    ])
    .where('status', 'in', ['pending', 'sent'])
    .where('resolvedAt', 'is', null)
    .limit(2000)
    .execute();
  if (!open.length) return 0;
  const dataOf = (row: Record<string, unknown>) =>
    parseJson<Record<string, unknown>>(row.data) ?? {};
  const idsOf = (
    types: readonly string[],
    field: (
      data: Record<string, unknown>,
      row: Record<string, unknown>,
    ) => string,
  ) => [
    ...new Set(
      open
        .filter((row) => types.includes(str(row.type)))
        .map((row) => field(dataOf(row), row))
        .filter(Boolean),
    ),
  ];
  const ticketIds = idsOf(
    ['ticketSlaWarning', 'ticketSlaBreached', 'ticketCustomerSilent'],
    (_, row) => str(row.subjectId),
  );
  const taskIds = idsOf(['taskDueSoon'], (_, row) => str(row.subjectId));
  const termIds = idsOf(['serviceExpiring'], (data) =>
    str(data.companyServiceId),
  );
  const [tickets, tasks, terms] = await Promise.all([
    ticketIds.length
      ? connection.query
          .selectFrom('tickets')
          .selectAll()
          .where('id', 'in', ticketIds)
          .execute()
      : Promise.resolve([]),
    taskIds.length
      ? connection.query
          .selectFrom('tasks')
          .select(['id', 'status', 'dueAt', 'ownerId'])
          .where('id', 'in', taskIds)
          .execute()
      : Promise.resolve([]),
    termIds.length
      ? connection.query
          .selectFrom('companyServices')
          .select(['id', 'companyId', 'serviceId', 'endDate'])
          .where('id', 'in', termIds)
          .execute()
      : Promise.resolve([]),
  ]);
  const ticketById = new Map(tickets.map((row) => [str(row.id), row]));
  const keyOf = new Map(
    (tickets.length
      ? await connection.query
          .selectFrom('ticketSubstatuses')
          .select(['id', 'key'])
          .where(
            'id',
            'in',
            tickets.map((row) => str(row.substatusId)),
          )
          .execute()
      : []
    ).map((row) => [str(row.id), str(row.key)]),
  );
  const taskById = new Map(tasks.map((row) => [str(row.id), row]));
  const termById = new Map(terms.map((row) => [str(row.id), row]));
  const later = new Set<string>();
  const owners = new Map<string, string>();
  if (terms.length) {
    for (const company of await connection.query
      .selectFrom('companies')
      .select(['id', 'ownerId'])
      .where('id', 'in', [...new Set(terms.map((t) => str(t.companyId)))])
      .execute())
      owners.set(str(company.id), str(company.ownerId));
    const siblings = await connection.query
      .selectFrom('companyServices')
      .select(['companyId', 'serviceId', 'endDate'])
      .where('companyId', 'in', [
        ...new Set(terms.map((t) => str(t.companyId))),
      ])
      .execute();
    for (const term of terms)
      if (
        siblings.some(
          (other) =>
            str(other.companyId) === str(term.companyId) &&
            str(other.serviceId) === str(term.serviceId) &&
            dayOf(other.endDate) > dayOf(term.endDate),
        )
      )
        later.add(str(term.id));
  }

  const done: { id: string; userId: string }[] = [];
  for (const row of open) {
    const data = dataOf(row);
    const type = str(row.type);
    let holds = true;
    if (type === 'ticketSlaWarning' || type === 'ticketSlaBreached') {
      const ticket = ticketById.get(str(row.subjectId));
      // Only its owner's: a reminder to someone who no longer owns the ticket no longer holds.
      if (!ticket || str(ticket.ownerId) !== str(row.userId)) holds = false;
      else {
        const timer = str(data.timer) as Timer;
        const state = slaView(slaPolicyOfRow(ticket), slaRecordOf(ticket), now)
          .timers[timer];
        // A warning holds while the timer is in its warning period, a breach while the timer is still overdue.
        holds =
          Boolean(state) &&
          state.at === null &&
          state.dueAt === str(data.dueAt) &&
          state.state ===
            (type === 'ticketSlaWarning' ? 'warning' : 'breached');
      }
    } else if (type === 'ticketCustomerSilent') {
      // Holds while the ticket still waits for the customer, in the same wait, with the same owner.
      const ticket = ticketById.get(str(row.subjectId));
      holds =
        Boolean(ticket) &&
        str(ticket!.ownerId) === str(row.userId) &&
        ticket!.status === 'paused' &&
        keyOf.get(str(ticket!.substatusId)) === WAITING_CUSTOMER_SUBSTATUS &&
        toDate(ticket!.statusChangedAt)?.toISOString() ===
          str(data.waitingSince);
    } else if (type === 'taskDueSoon') {
      const task = taskById.get(str(row.subjectId));
      holds =
        Boolean(task) &&
        str(task!.ownerId) === str(row.userId) &&
        str(task!.status) === 'todo' &&
        toDate(task!.dueAt)?.toISOString() === str(data.dueAt);
    } else if (type === 'serviceExpiring') {
      const term = termById.get(str(data.companyServiceId));
      holds =
        Boolean(term) &&
        owners.get(str(term!.companyId)) === str(row.userId) &&
        dayOf(term!.endDate) === str(data.endsOn) &&
        dayOf(term!.endDate) >= today &&
        !later.has(str(term!.id));
    }
    if (!holds) done.push({ id: str(row.id), userId: str(row.userId) });
  }
  return settleNotices(connection, done);
}
