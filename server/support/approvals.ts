// Business approvals: whom an item's approvers setting names, and the read models the routes answer with.

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';
import type {
  AvailableTransition,
  LifecycleRuntime,
  TransitionEntry,
} from '@nocobase/lifecycle';

import {
  resolveReviewerSelections,
  type ReviewerSelection,
} from '@nocobase/lifecycle';

import {
  amountOf,
  APPROVAL_LIFECYCLE,
  approvalLifecycle,
  APPLICANT_STATES,
  type ApprovalState,
  isApplicantState,
} from '../lifecycles/approvals.js';
import { companyLogos, type CompanyLogoView, filesOf } from './files.js';
import { presetParameters } from './presets.js';
import { APPROVALS_RESOURCE } from './resources.js';
import { sortableId, toDate } from './ticket-rows.js';
import {
  activeUsers,
  allocateNumber,
  byIds,
  substatusesById,
  userNames,
  type Named,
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

export const APPROVAL_NUMBER_COUNTER = 'approvalNumber';

/** An amount as the API answers it: text with two decimals, or null. */
export function amountText(value: unknown): string | null {
  const amount = amountOf(value);
  return amount === null ? null : amount.toFixed(2);
}

// Approvers.

/** An approval item's key, which its approvers setting is kept under. */
async function itemKeyOf(
  connection: DatabaseConnection,
  itemId: string,
): Promise<string | null> {
  const row = await connection.query
    .selectFrom('approvalItems')
    .select('key')
    .where('id', '=', itemId)
    .executeTakeFirst();
  return row ? str(row.key) : null;
}

/** The permission set that may do everything (`server/config/authorization.ts`). */
const ROOT_PERMISSION_SET = 'root';

/** A stored JSON column may come back encoded once more than it was written. */
function decodeJson(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

/** Whether a permission set's stored grants include `support.approvals` `decide`. */
function grantsDecide(stored: unknown): boolean {
  const grants = decodeJson(stored);
  return (
    Array.isArray(grants) &&
    grants.some((grant) => {
      const { resource, actions } = grant as {
        resource?: { type?: unknown; id?: unknown };
        actions?: readonly { action?: unknown }[];
      };
      return (
        resource?.type === 'composite' &&
        resource.id === APPROVALS_RESOURCE &&
        Array.isArray(actions) &&
        (actions as readonly { action?: unknown }[]).some(
          (entry) => entry.action === 'decide',
        )
      );
    })
  );
}

/**
 * Who may decide approvals (`support.approvals` `decide`), as two reads whatever the number of people: the keys of the
 * permission sets that grant it (always the unrestricted one), and whether one of them is assigned to every signed-in
 * person, in which case `everyone` holds and the keys need not be matched per person.
 */
export async function approvalDecidingSets(
  connection: DatabaseConnection,
): Promise<{ everyone: boolean; keys: string[] }> {
  const sets = await connection.query
    .selectFrom('authorizationPermissionSets')
    .select(['key', 'grants'])
    .execute();
  const keys = [
    ROOT_PERMISSION_SET,
    ...sets
      .filter((set) => str(set.key) !== ROOT_PERMISSION_SET)
      .filter((set) => grantsDecide(set.grants))
      .map((set) => str(set.key)),
  ];
  const everyone = await connection.query
    .selectFrom('authorizationPermissionSetAssignments')
    .select('permissionSetKey')
    .where('subjectType', '=', 'authenticated')
    .where('subjectId', '=', '*')
    .where('permissionSetKey', 'in', keys)
    .executeTakeFirst();
  return { everyone: Boolean(everyone), keys };
}

/**
 * Of `userIds`, those who may decide approvals: a permission set assigned to them, or to every signed-in person,
 * grants it, or they hold the unrestricted one. Three reads for any number of people (two when a deciding set is
 * given to everyone signed in), each set's grants included. Read from the stored permission
 * sets through `connection`, so it answers inside the transaction that asks (the authorization service would wait for
 * another connection).
 */
export async function approvalDeciders(
  connection: DatabaseConnection,
  userIds: readonly string[],
): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const { everyone, keys } = await approvalDecidingSets(connection);
  if (everyone) return new Set(userIds);
  const rows = await connection.query
    .selectFrom('authorizationPermissionSetAssignments')
    .select('subjectId')
    .where('subjectType', '=', 'user')
    .where('subjectId', 'in', [...new Set(userIds)])
    .where('permissionSetKey', 'in', keys)
    .execute();
  return new Set(rows.map((row) => str(row.subjectId)));
}

/** Whether one person may decide approvals; see `approvalDeciders`. */
export async function decidesApprovals(
  connection: DatabaseConnection,
  userId: string,
): Promise<boolean> {
  return (await approvalDeciders(connection, [userId])).has(userId);
}

/**
 * Whom the item's approvers setting names: the people it names and everyone holding a role it names, without the
 * applicant and anyone who cannot decide (a disabled or customer account, or one without the permission to decide
 * approvals). Empty when nothing is set.
 * Until the setting is saved, it is the definition's default, the supervisor role.
 */
export async function configuredApprovers(
  connection: DatabaseConnection,
  input: {
    readonly itemKey: string;
    readonly applicantId: string;
    /** The item's approvers as an approval was created with them; absent, they are read as set now. */
    readonly selections?: readonly ReviewerSelection[];
  },
): Promise<string[]> {
  let selections = input.selections;
  if (!selections) {
    const read = presetParameters.current;
    const stored = read
      ? await read(APPROVAL_LIFECYCLE, connection)
      : undefined;
    // Never saved: the definition's defaults, as the workflow page shows them.
    const values: Record<string, unknown> =
      stored ?? approvalLifecycle.parameters;
    selections = (values[input.itemKey] ??
      []) as unknown as ReviewerSelection[];
  }
  if (!selections.length) return [];
  // Every candidate the selectors name, so whether they may approve is read once for all of them, not per person.
  const named = new Set<string>();
  const naming =
    (select: (id: string) => Promise<string[]>) => async (id: string) => {
      const ids = await select(id);
      for (const userId of ids) named.add(userId);
      return ids;
    };
  let approving: Promise<Set<string>> | undefined;
  const mayApprove = async (): Promise<Set<string>> => {
    const ids = [...named].filter((id) => id !== input.applicantId);
    const [active, deciders] = await Promise.all([
      activeUsers(connection, ids),
      approvalDeciders(connection, ids),
    ]);
    return new Set(ids.filter((id) => active.has(id) && deciders.has(id)));
  };
  const people = await resolveReviewerSelections(
    selections,
    {
      scope: 'approvals',
      applicantId: input.applicantId,
      transactionHandle: connection,
    },
    {
      selectors: {
        user: naming(async (id) => [id]),
        role: naming(async (key) =>
          (
            await connection.query
              .selectFrom('authorizationPermissionSetAssignments')
              .select('subjectId')
              .where('subjectType', '=', 'user')
              .where('permissionSetKey', '=', key)
              .execute()
          ).map((row) => str(row.subjectId)),
        ),
      },
      eligible: async (userId) =>
        (await (approving ??= mayApprove())).has(userId),
    },
  );
  return [...people];
}

/**
 * The people an item's approvers setting gives the caller to choose from, by name; empty means anyone. For an
 * approval already there (`approvalId`), the setting as the approval was created with it, which is what its
 * submission checks against; for one not created yet, the setting as it is now.
 */
export async function approverOptions(
  connection: DatabaseConnection,
  request: {
    itemId: string;
    applicantId: string;
    approvalId?: string;
    /** The item's key when the caller has already read it; null when the item does not exist. */
    itemKey?: string | null;
  },
): Promise<{ approvers: Named[] }> {
  const itemKey =
    request.itemKey === undefined
      ? await itemKeyOf(connection, request.itemId)
      : request.itemKey;
  const frozen =
    request.approvalId && presetParameters.frozen
      ? (
          await presetParameters.frozen(
            APPROVAL_LIFECYCLE,
            [request.approvalId],
            connection,
          )
        ).get(request.approvalId)
      : undefined;
  const ids = itemKey
    ? await configuredApprovers(connection, {
        itemKey,
        applicantId: request.applicantId,
        ...(frozen
          ? {
              selections: (frozen[itemKey] ??
                []) as unknown as ReviewerSelection[],
            }
          : {}),
      })
    : [];
  const names = await userNames(connection, ids);
  return {
    approvers: ids
      .map((id) => names.get(id))
      .filter((person): person is Named => Boolean(person))
      .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')),
  };
}

// Writes.

export interface NewApproval {
  ticketId: string;
  itemId: string;
  amount: number | null;
  description: string | null;
  /** Chosen by the applicant; null to take the item's one configured approver, if it has one. */
  approverId: string | null;
}

/** Creates a draft through the lifecycle. A draft writes nothing on the ticket. */
export async function createApproval(
  connection: DatabaseConnection,
  runtime: LifecycleRuntime,
  input: NewApproval,
  applicantId: string,
  /** When it is created; now by default (the demo dataset dates its approvals). */
  now: Date = new Date(),
): Promise<{ id: string; number: number }> {
  const id = randomUUID();
  const number = await allocateNumber(connection, APPROVAL_NUMBER_COUNTER);
  const itemKey = input.approverId
    ? null
    : await itemKeyOf(connection, input.itemId);
  const configured = itemKey
    ? await configuredApprovers(connection, { itemKey, applicantId })
    : [];
  const suggested = configured.length === 1 ? configured[0] : null;
  await runtime.create(
    APPROVAL_LIFECYCLE,
    {
      id,
      number,
      itemId: input.itemId,
      ticketId: input.ticketId,
      amount: input.amount,
      description: input.description,
      applicantId,
      approverId: input.approverId ?? suggested,
      approverSource: input.approverId ? 'manual' : suggested ? 'rule' : null,
      submittedAt: null,
      decidedAt: null,
      decisionComment: null,
      createdById: applicantId,
      createdAt: now,
      updatedAt: now,
    },
    { actor: { id: applicantId }, transaction: connection },
  );
  return { id, number };
}

/**
 * Submits a draft inside the caller's transaction, so a refusal rolls back what the caller saved with it. The
 * lifecycle's `submit` decides; the caller maps its refusal.
 */
export async function submitApproval(
  connection: DatabaseConnection,
  runtime: LifecycleRuntime,
  id: string,
  actorId: string,
  version: number,
): Promise<void> {
  await runtime.fire(APPROVAL_LIFECYCLE, id, 'submit', {
    actor: { id: actorId },
    manual: true,
    input: {},
    expect: { version },
    transaction: connection,
  });
}

/**
 * Writes fields of a draft on the condition that nobody changed it since `version` was read, and moves the version
 * on so a submission decided on the old one is refused.
 */
export async function updateApprovalIf(
  connection: DatabaseConnection,
  id: string,
  version: number,
  values: Record<string, unknown>,
): Promise<boolean> {
  const result = await connection.repository('approvals').updateMany({
    // A draft, or one withdrawn: still the applicant's to change.
    filter: (f) =>
      f.and([
        f.string('id').eq(id),
        f.number('lifecycleVersion').eq(version),
        f.or(APPLICANT_STATES.map((state) => f.string('status').eq(state))),
      ]),
    values: { ...values, lifecycleVersion: version + 1 },
  });
  return result.updatedCount > 0;
}

// Read models.

export interface ApprovalItemView {
  id: string;
  key: string;
  name: string | null;
}

export interface ApprovalSummaryView {
  id: string;
  number: number;
  status: ApprovalState;
  item: ApprovalItemView | null;
  /** With its owner now: an approval's owner is its ticket's, shown and never set on the approval. */
  ticket: {
    id: string;
    number: number;
    title: string;
    owner: Named | null;
    /** Whose request it is, as a list row names it: the ticket's company, with its short name and logo. */
    company: {
      id: string;
      name: string;
      shortName: string | null;
      logo: CompanyLogoView | null;
    } | null;
  } | null;
  amount: string | null;
  applicant: Named | null;
  approver: Named | null;
  submittedAt: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** List rows, with a fixed number of queries whatever the page size. */
export async function approvalSummaries(
  connection: DatabaseConnection,
  rows: readonly Row[],
): Promise<ApprovalSummaryView[]> {
  return (await summarizeApprovals(connection, rows)).views;
}

/** The summaries, with the ticket and company rows they were made from, so a detail does not read them again. */
async function summarizeApprovals(
  connection: DatabaseConnection,
  rows: readonly Row[],
) {
  const [items, tickets, people] = await Promise.all([
    byIds(
      connection,
      'approvalItems',
      ['id', 'key', 'name'],
      rows.map((row) => row.itemId),
    ),
    byIds(
      connection,
      'tickets',
      [
        'id',
        'number',
        'title',
        'ownerId',
        'companyId',
        'status',
        'substatusId',
        'updatedAt',
      ],
      rows.map((row) => row.ticketId),
    ),
    userNames(
      connection,
      rows.flatMap((row) => [row.applicantId, row.approverId]),
    ),
  ]);
  const [owners, companies] = await Promise.all([
    userNames(
      connection,
      [...tickets.values()].map((ticket) => ticket.ownerId),
    ),
    byIds(
      connection,
      'companies',
      ['id', 'name', 'shortName', 'logoFileId'],
      [...tickets.values()].map((ticket) => ticket.companyId),
    ),
  ]);
  const logos = await companyLogos(connection, [...companies.values()]);
  const views: ApprovalSummaryView[] = rows.map((row) => {
    const item = items.get(str(row.itemId));
    const ticket = tickets.get(str(row.ticketId));
    const company = ticket ? companies.get(str(ticket.companyId)) : undefined;
    return {
      id: str(row.id),
      number: Number(row.number),
      status: str(row.status) as ApprovalState,
      item: item
        ? { id: str(item.id), key: str(item.key), name: text(item.name) }
        : null,
      ticket: ticket
        ? {
            id: str(ticket.id),
            number: Number(ticket.number),
            title: str(ticket.title),
            owner: ticket.ownerId
              ? (owners.get(str(ticket.ownerId)) ?? null)
              : null,
            company: company
              ? {
                  id: str(company.id),
                  name: str(company.name),
                  shortName: text(company.shortName),
                  logo: logos.get(str(company.id)) ?? null,
                }
              : null,
          }
        : null,
      amount: amountText(row.amount),
      applicant: people.get(str(row.applicantId)) ?? null,
      approver: row.approverId
        ? (people.get(str(row.approverId)) ?? null)
        : null,
      submittedAt: iso(row.submittedAt),
      decidedAt: iso(row.decidedAt),
      createdAt: iso(row.createdAt) ?? '',
      updatedAt: iso(row.updatedAt) ?? '',
    };
  });
  return { views, tickets, companies, logos };
}

export interface ApprovalDetailExtras {
  can: {
    edit: boolean;
    delete: boolean;
    submit: boolean;
    withdraw: boolean;
    decide: boolean;
  };
  available: readonly AvailableTransition[];
  ticketCanOpen: boolean;
  userId: string;
  /** The approval's lifecycle log, oldest first. */
  transitions: readonly TransitionEntry[];
}

export async function approvalDetail(
  connection: DatabaseConnection,
  row: Row,
  extras: ApprovalDetailExtras,
) {
  // The ticket and its company as the summary read them, its status and when it last changed included.
  const read = await summarizeApprovals(connection, [row]);
  const [summary] = read.views;
  const ticket = read.tickets.get(str(row.ticketId));
  const company = ticket
    ? read.companies.get(str(ticket.companyId))
    : undefined;
  const logos = read.logos;
  // As a task's linked ticket shows: its status in detail, its company's logo, and when it last changed.
  const substatuses = await substatusesById(
    connection,
    ticket ? [ticket.substatusId] : [],
  );
  const status = str(row.status) as ApprovalState;
  // Drafts and withdrawn approvals offer the same choices that submission checks against.
  const approverChoices = isApplicantState(status)
    ? await approverOptions(connection, {
        approvalId: str(row.id),
        itemId: str(row.itemId),
        itemKey: summary.item?.key ?? null,
        applicantId: str(row.applicantId),
      })
    : null;
  // What its people said while it was decided, oldest first, shown in its history in time order.
  const commentRows = await connection.query
    .selectFrom('approvalComments')
    .selectAll()
    .where('approvalId', '=', str(row.id))
    .orderBy('createdAt', 'asc')
    .orderBy('id', 'asc')
    .execute();
  const actors = await userNames(connection, [
    ...extras.transitions.map((entry) => entry.actorId),
    ...commentRows.map((comment) => comment.authorId),
  ]);
  const comments = commentRows.map((comment) => ({
    id: str(comment.id),
    author: actors.get(str(comment.authorId)) ?? {
      id: str(comment.authorId),
      name: null,
    },
    content: str(comment.content),
    at: toDate(comment.createdAt)?.toISOString() ?? '',
  }));
  // Whom each submission went to, as the ticket's timeline wrote it then: withdrawn, a draft's approver may change before
  // it is submitted again, so a later submission names someone else.
  const submittedTo = ticket
    ? await submissionApprovers(connection, str(ticket.id), str(row.id))
    : [];
  const submitters = await userNames(
    connection,
    submittedTo.map((entry) => entry.id),
  );
  let submission = 0;
  const activities = await approvalActivities(connection, str(row.id));
  const approver = summary.approver;
  const history = extras.transitions.map((entry) => {
    const submitted =
      entry.transition === 'submit' ? submittedTo[submission++] : undefined;
    const comment =
      typeof entry.input.comment === 'string' && entry.input.comment.trim()
        ? entry.input.comment.trim()
        : null;
    return {
      transition: entry.from === null ? 'create' : entry.transition,
      from: (entry.from ?? null) as ApprovalState | null,
      to: entry.to as ApprovalState,
      at: entry.at,
      actor: actors.get(entry.actorId) ?? { id: entry.actorId, name: null },
      comment,
      // The one it went to then; without its timeline entry, today's.
      approver:
        entry.transition !== 'submit'
          ? null
          : submitted
            ? (submitters.get(submitted.id) ?? {
                id: submitted.id,
                name: submitted.name,
              })
            : approver,
    };
  });
  return {
    ...summary,
    ticket: ticket
      ? {
          id: str(ticket.id),
          number: Number(ticket.number),
          title: str(ticket.title),
          status: str(ticket.status) as TicketState,
          substatus: substatuses.get(str(ticket.substatusId)) ?? null,
          updatedAt: toDate(ticket.updatedAt)?.toISOString() ?? '',
          owner: summary.ticket?.owner ?? null,
          company: company
            ? {
                id: str(company.id),
                name: str(company.name),
                shortName: text(company.shortName),
                logo: logos.get(str(company.id)) ?? null,
              }
            : null,
          canOpen: extras.ticketCanOpen,
        }
      : null,
    description: text(row.description),
    approverSource: (text(row.approverSource) ?? null) as
      'rule' | 'manual' | null,
    decisionComment: text(row.decisionComment),
    statusChangedAt: iso(row.statusChangedAt) ?? '',
    version: Number(row.lifecycleVersion ?? 0),
    approverChoices,
    isApplicant: str(row.applicantId) === extras.userId,
    isApprover:
      Boolean(row.approverId) && str(row.approverId) === extras.userId,
    available: [...extras.available],
    can: extras.can,
    history,
    comments,
    activities,
    files:
      (await filesOf(connection, 'approval', [str(row.id)])).get(str(row.id)) ??
      [],
  };
}

export type ApprovalDetailView = Awaited<ReturnType<typeof approvalDetail>>;

/**
 * The approver of each of an approval's submissions, oldest first, from the `approvalSubmitted` entries its lifecycle
 * wrote on the ticket (`recordOnTicket`), which name whom it went to at that moment.
 */
async function submissionApprovers(
  connection: DatabaseConnection,
  ticketId: string,
  approvalId: string,
): Promise<{ id: string; name: string | null }[]> {
  const rows = await connection.query
    .selectFrom('ticketEntries')
    .select(['changes'])
    .where('ticketId', '=', ticketId)
    .where('action', '=', 'approvalSubmitted')
    .orderBy('at', 'asc')
    .orderBy('id', 'asc')
    .execute();
  const result: { id: string; name: string | null }[] = [];
  for (const row of rows) {
    const raw: unknown =
      typeof row.changes === 'string' ? JSON.parse(row.changes) : row.changes;
    if (!Array.isArray(raw)) continue;
    const field = (name: string): unknown =>
      (raw as { field?: unknown; to?: unknown }[]).find(
        (change) => change.field === name,
      )?.to;
    if (field('approvalId') !== approvalId) continue;
    const id = field('approverId');
    if (typeof id !== 'string' || !id) continue;
    const name = field('approverName');
    result.push({ id, name: typeof name === 'string' ? name : null });
  }
  return result;
}

/**
 * Writes a comment on an approval as `authorId`, through the Repository so the pages showing the approval are told
 * (`support:approvals`), and touches the approval so lists that show the latest change move it.
 */
export async function addApprovalComment(
  connection: DatabaseConnection,
  input: {
    readonly approvalId: string;
    readonly authorId: string;
    readonly content: string;
  },
): Promise<{ readonly id: string }> {
  const now = new Date();
  const id = randomUUID();
  await connection.repository('approvalComments').createOne({
    values: {
      id,
      approvalId: input.approvalId,
      authorId: input.authorId,
      content: input.content,
      createdAt: now,
      updatedAt: now,
    },
  });
  await connection.query
    .updateTable('approvals')
    .set({ updatedAt: now })
    .where('id', '=', input.approvalId)
    .execute();
  return { id };
}

/** What an approval edit changed: its item or approver as they read then, or that its description changed. */
export type ApprovalActivityAction =
  'ticketChanged' | 'itemChanged' | 'approverChanged' | 'descriptionChanged';

/**
 * Writes what the applicant changed on an approval, through the Repository so the pages showing it are told
 * (`support:approvals`). `from` and `to` name the item or the person as they were, so the history keeps reading so.
 */
export async function recordApprovalActivity(
  connection: DatabaseConnection,
  input: {
    readonly approvalId: string;
    readonly actorId: string;
    readonly action: ApprovalActivityAction;
    readonly from?: unknown;
    readonly to?: unknown;
  },
): Promise<void> {
  await connection.repository('approvalActivities').createOne({
    values: {
      // Ordered as written: one edit's several changes share a moment.
      id: sortableId(),
      approvalId: input.approvalId,
      actorId: input.actorId,
      action: input.action,
      changes:
        input.from === undefined && input.to === undefined
          ? null
          : { from: input.from ?? null, to: input.to ?? null },
      createdAt: new Date(),
    },
  });
}

/** An approval's edits, oldest first, with whoever made them. */
async function approvalActivities(
  connection: DatabaseConnection,
  approvalId: string,
): Promise<
  {
    id: string;
    action: ApprovalActivityAction;
    actor: { id: string; name: string | null };
    from: unknown;
    to: unknown;
    at: string;
  }[]
> {
  const rows = await connection.query
    .selectFrom('approvalActivities')
    .selectAll()
    .where('approvalId', '=', approvalId)
    .orderBy('createdAt', 'asc')
    .orderBy('id', 'asc')
    .execute();
  const actors = await userNames(
    connection,
    rows.map((row) => row.actorId),
  );
  return rows.map((row) => {
    const raw: unknown =
      typeof row.changes === 'string' ? JSON.parse(row.changes) : row.changes;
    const changes =
      raw && typeof raw === 'object'
        ? (raw as { from?: unknown; to?: unknown })
        : {};
    return {
      id: str(row.id),
      action: str(row.action) as ApprovalActivityAction,
      actor: actors.get(str(row.actorId)) ?? {
        id: str(row.actorId),
        name: null,
      },
      from: changes.from ?? null,
      to: changes.to ?? null,
      at: toDate(row.createdAt)?.toISOString() ?? '',
    };
  });
}
