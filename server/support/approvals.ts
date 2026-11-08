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
  APPROVERS_GROUP,
  type ApprovalState,
} from '../lifecycles/approvals.js';
import { filesOf } from './files.js';
import { presetParameters } from './presets.js';
import { toDate } from './ticket-rows.js';
import {
  activeUsers,
  allocateNumber,
  byIds,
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

/**
 * Whom the item's approvers setting names: the people it names and everyone holding a role it names, without the
 * applicant and anyone who can no longer decide (a disabled or customer account). Empty when nothing is set.
 * Until the setting is saved, it is the definition's default, the supervisor role.
 */
export async function configuredApprovers(
  connection: DatabaseConnection,
  input: { readonly itemKey: string; readonly applicantId: string },
): Promise<string[]> {
  const read = presetParameters.current;
  const stored = read ? await read(APPROVERS_GROUP, connection) : undefined;
  // Never saved: the definition's defaults, as the workflow page shows them.
  const values: Record<string, unknown> =
    stored ?? approvalLifecycle.parameters;
  const selections = (values[input.itemKey] ??
    []) as unknown as ReviewerSelection[];
  if (!selections.length) return [];
  const people = await resolveReviewerSelections(
    selections,
    {
      scope: 'approvals',
      applicantId: input.applicantId,
      transactionHandle: connection,
    },
    {
      selectors: {
        user: async (id) => [id],
        role: async (key) =>
          (
            await connection.query
              .selectFrom('authorizationPermissionSetAssignments')
              .select('subjectId')
              .where('subjectType', '=', 'user')
              .where('permissionSetKey', '=', key)
              .execute()
          ).map((row) => str(row.subjectId)),
      },
      eligible: async (userId) =>
        userId !== input.applicantId &&
        (await activeUsers(connection, [userId])).has(userId),
    },
  );
  return [...people];
}

/** The people an item's approvers setting gives the caller to choose from, by name; empty means anyone. */
export async function approverOptions(
  connection: DatabaseConnection,
  request: { itemId: string; applicantId: string },
): Promise<{ approvers: Named[] }> {
  const itemKey = await itemKeyOf(connection, request.itemId);
  const ids = itemKey
    ? await configuredApprovers(connection, {
        itemKey,
        applicantId: request.applicantId,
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
    filter: { id, lifecycleVersion: version, status: 'draft' },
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
  ticket: { id: string; number: number; title: string } | null;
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
      ['id', 'number', 'title'],
      rows.map((row) => row.ticketId),
    ),
    userNames(
      connection,
      rows.flatMap((row) => [row.applicantId, row.approverId]),
    ),
  ]);
  return rows.map((row) => {
    const item = items.get(str(row.itemId));
    const ticket = tickets.get(str(row.ticketId));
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
}

export interface ApprovalDetailExtras {
  can: {
    edit: boolean;
    delete: boolean;
    submit: boolean;
    withdraw: boolean;
    decide: boolean;
    copy: boolean;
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
  const [summary] = await approvalSummaries(connection, [row]);
  const ticket = await connection.query
    .selectFrom('tickets')
    .select(['id', 'number', 'title', 'status', 'companyId'])
    .where('id', '=', str(row.ticketId))
    .executeTakeFirst();
  const company = ticket
    ? await connection.query
        .selectFrom('companies')
        .select(['id', 'name'])
        .where('id', '=', str(ticket.companyId))
        .executeTakeFirst()
    : undefined;
  const status = str(row.status) as ApprovalState;
  // A draft shows whom the item's approvers setting offers, so the form can offer it.
  const approverChoices =
    status === 'draft'
      ? await approverOptions(connection, {
          itemId: str(row.itemId),
          applicantId: str(row.applicantId),
        })
      : null;
  const actors = await userNames(
    connection,
    extras.transitions.map((entry) => entry.actorId),
  );
  const approver = summary.approver;
  const history = extras.transitions.map((entry) => {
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
      // The approver never changes after submission, so the submission names today's.
      approver: entry.transition === 'submit' ? approver : null,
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
          company: company
            ? { id: str(company.id), name: str(company.name) }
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
    files:
      (await filesOf(connection, 'approval', [str(row.id)])).get(str(row.id)) ??
      [],
  };
}

export type ApprovalDetailView = Awaited<ReturnType<typeof approvalDetail>>;
