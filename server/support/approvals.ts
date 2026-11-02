// Business approvals: matching the approval rules, and the read models the routes answer with.

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';
import type {
  AvailableTransition,
  LifecycleRuntime,
  TransitionEntry,
} from '@nocobase/lifecycle';

import {
  amountOf,
  APPROVAL_LIFECYCLE,
  type ApprovalState,
  type ApproverChoice,
} from '../lifecycles/approvals.js';
import { filesOf } from './files.js';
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

// Rules.

export interface ApprovalRule {
  readonly id: string;
  readonly itemId: string | null;
  readonly minAmount: number | null;
  readonly approverId: string;
  readonly sort: number;
  readonly enabled: boolean;
}

export function ruleOf(row: Row): ApprovalRule {
  return {
    id: str(row.id),
    itemId: text(row.itemId),
    minAmount: amountOf(row.minAmount),
    approverId: str(row.approverId),
    sort: Number(row.sort ?? 0),
    enabled: Boolean(row.enabled),
  };
}

/**
 * The first enabled rule, by `sort` then id, whose item matches (or is any item) and whose minimum amount the amount
 * reaches (a request without an amount matches only rules without a minimum), skipping a rule whose approver is the
 * applicant or can no longer decide. Null when none is left: the applicant chooses the approver.
 */
export function matchApprovalRule(
  rules: readonly ApprovalRule[],
  request: {
    readonly itemId: string;
    readonly amount: number | null;
    readonly applicantId: string;
  },
  eligible: (userId: string) => boolean,
): ApprovalRule | null {
  const ordered = [...rules].sort(
    (a, b) => a.sort - b.sort || a.id.localeCompare(b.id),
  );
  for (const rule of ordered) {
    if (!rule.enabled) continue;
    if (rule.itemId !== null && rule.itemId !== request.itemId) continue;
    if (
      rule.minAmount !== null &&
      (request.amount === null || request.amount < rule.minAmount)
    )
      continue;
    if (rule.approverId === request.applicantId) continue;
    if (!eligible(rule.approverId)) continue;
    return rule;
  }
  return null;
}

/** The approver the current rules give a request, read through `connection`. */
export async function ruleApprover(
  connection: DatabaseConnection,
  request: { itemId: string; amount: number | null; applicantId: string },
): Promise<ApproverChoice | null> {
  const rules = (
    await connection.query.selectFrom('approvalRules').selectAll().execute()
  ).map(ruleOf);
  const eligible = await activeUsers(connection, [
    ...new Set(
      rules.filter((rule) => rule.enabled).map((rule) => rule.approverId),
    ),
  ]);
  const rule = matchApprovalRule(rules, request, (id) => eligible.has(id));
  return rule
    ? { approverId: rule.approverId, ruleId: rule.id, source: 'rule' }
    : null;
}

export interface ApprovalRuleRefView {
  id: string;
  item: ApprovalItemView | null;
  minAmount: string | null;
}

/** Rules by id as an approval shows them: item and minimum, as they are now. */
export async function ruleRefs(
  connection: DatabaseConnection,
  ids: readonly (string | null | undefined)[],
): Promise<Map<string, ApprovalRuleRefView>> {
  const rules = await byIds(
    connection,
    'approvalRules',
    ['id', 'itemId', 'minAmount'],
    ids.filter(Boolean),
  );
  const items = await byIds(
    connection,
    'approvalItems',
    ['id', 'key', 'name'],
    [...rules.values()].map((rule) => rule.itemId),
  );
  return new Map(
    [...rules.values()].map((rule) => {
      const item = rule.itemId ? items.get(str(rule.itemId)) : undefined;
      return [
        str(rule.id),
        {
          id: str(rule.id),
          item: item
            ? { id: str(item.id), key: str(item.key), name: text(item.name) }
            : null,
          minAmount: amountText(rule.minAmount),
        },
      ];
    }),
  );
}

/** Whom the current rules pick for a request, with the rule; null when none applies. */
export async function approverSuggestion(
  connection: DatabaseConnection,
  request: { itemId: string; amount: number | null; applicantId: string },
): Promise<{ approver: Named | null; rule: ApprovalRuleRefView } | null> {
  const choice = await ruleApprover(connection, request);
  if (!choice?.ruleId) return null;
  const [people, rules] = await Promise.all([
    userNames(connection, [choice.approverId]),
    ruleRefs(connection, [choice.ruleId]),
  ]);
  const rule = rules.get(choice.ruleId);
  return rule
    ? { approver: people.get(choice.approverId) ?? null, rule }
    : null;
}

// Writes.

export interface NewApproval {
  ticketId: string;
  itemId: string;
  amount: number | null;
  description: string | null;
  /** Chosen by the applicant; null to follow the rules. */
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
  const suggested = input.approverId
    ? null
    : await ruleApprover(connection, {
        itemId: input.itemId,
        amount: input.amount,
        applicantId,
      });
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
      approverId: input.approverId ?? suggested?.approverId ?? null,
      approverSource: input.approverId ? 'manual' : suggested ? 'rule' : null,
      ruleId: suggested?.ruleId ?? null,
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
  // A draft shows whom the current rules would pick, so the form can offer it.
  const suggestedApprover =
    status === 'draft'
      ? await approverSuggestion(connection, {
          itemId: str(row.itemId),
          amount: amountOf(row.amount),
          applicantId: str(row.applicantId),
        })
      : null;
  const [rules, actors] = await Promise.all([
    ruleRefs(connection, [text(row.ruleId)]),
    userNames(
      connection,
      extras.transitions.map((entry) => entry.actorId),
    ),
  ]);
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
    rule: rules.get(str(row.ruleId)) ?? null,
    decisionComment: text(row.decisionComment),
    statusChangedAt: iso(row.statusChangedAt) ?? '',
    version: Number(row.lifecycleVersion ?? 0),
    suggestedApprover,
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
