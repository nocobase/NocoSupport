// Auto-assignment: a ticket created without an owner — a colleague left it unassigned, or a customer submitted it in
// the portal — is given one by the first enabled rule, in order, whose conditions all hold. A rule names people and
// how to choose among them; only enabled colleagues are chosen (never a customer's portal account), the others are
// skipped, and when nobody is left the ticket stays unassigned: the next rules are not asked. The whole feature
// follows the `assignment` setting's switch.

import type { DatabaseConnection } from '@nocobase/db';

import { inboxRuntime } from './inbox.js';
import { readSetting } from './settings.js';
import { parseJson } from './ticket-rows.js';
import {
  activeUsers,
  allocateNumber,
  appendEntry,
  updateTicketIf,
} from './tickets.js';

type Row = Record<string, unknown>;

export const ASSIGNMENT_STRATEGIES = [
  'fixed',
  'roundRobin',
  'leastLoad',
] as const;
export type AssignmentStrategy = (typeof ASSIGNMENT_STRATEGIES)[number];
export const TICKET_SOURCES = [
  'manual',
  'portal',
  'email',
  'form',
  'discord',
  'slack',
  'teams',
  'whatsapp',
  'feishu',
  'wechat',
  'api',
] as const;

export interface AssignmentRule {
  readonly id: string;
  readonly name: string;
  readonly sort: number;
  readonly enabled: boolean;
  /** Each condition: null or empty for any. */
  readonly serviceIds: readonly string[] | null;
  /** Any of them. */
  readonly tagIds: readonly string[] | null;
  readonly sources: readonly string[] | null;
  readonly priorities: readonly string[] | null;
  /** The time window: ISO weekdays (1 Monday … 7 Sunday) and `HH:MM` local to `timezone`; null for always. */
  readonly weekdays: readonly number[] | null;
  readonly timeFrom: string | null;
  readonly timeTo: string | null;
  readonly timezone: string | null;
  readonly strategy: AssignmentStrategy;
  readonly assigneeIds: readonly string[];
}

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';
const list = <T>(value: unknown): T[] | null => {
  const parsed = parseJson<unknown>(value);
  return Array.isArray(parsed) ? (parsed as T[]) : null;
};

export function assignmentRuleOf(row: Row): AssignmentRule {
  return {
    id: str(row.id),
    name: str(row.name),
    sort: Number(row.sort ?? 0),
    enabled: Boolean(row.enabled),
    serviceIds: list<string>(row.serviceIds),
    tagIds: list<string>(row.tagIds),
    sources: list<string>(row.sources),
    priorities: list<string>(row.priorities),
    weekdays: list<number>(row.weekdays),
    timeFrom: typeof row.timeFrom === 'string' ? row.timeFrom : null,
    timeTo: typeof row.timeTo === 'string' ? row.timeTo : null,
    timezone: typeof row.timezone === 'string' ? row.timezone : null,
    strategy: str(row.strategy) as AssignmentStrategy,
    assigneeIds: list<string>(row.assigneeIds) ?? [],
  };
}

/** What the rules look at, as the ticket was created. */
export interface TicketFacts {
  readonly serviceId: string;
  readonly tagIds: readonly string[];
  readonly source: string;
  readonly priority: string;
  readonly at: Date;
}

const WEEKDAYS: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

/** The ISO weekday and minutes since midnight that `at` shows in `zone`; null for an unknown zone. */
export function localClock(
  at: Date,
  zone: string,
): { weekday: number; minutes: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(at);
    const part = (type: string) => parts.find((p) => p.type === type)?.value;
    const weekday = WEEKDAYS[part('weekday') ?? ''];
    if (!weekday) return null;
    return {
      weekday,
      minutes: (Number(part('hour')) % 24) * 60 + Number(part('minute')),
    };
  } catch {
    return null;
  }
}

const minutesOf = (value: string): number => {
  const [h, m] = value.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

/**
 * Whether `at` falls in the rule's window. `from` before `to` is a window within a day; `to` before `from` crosses
 * midnight (22:00–08:00), and the hours after midnight belong to the weekday the window started on.
 */
export function inWindow(rule: AssignmentRule, at: Date): boolean {
  if (!rule.weekdays?.length || !rule.timeFrom || !rule.timeTo) return true;
  const clock = localClock(at, rule.timezone || 'UTC');
  if (!clock) return false;
  const from = minutesOf(rule.timeFrom);
  const to = minutesOf(rule.timeTo);
  if (from < to)
    return (
      rule.weekdays.includes(clock.weekday) &&
      clock.minutes >= from &&
      clock.minutes < to
    );
  if (clock.minutes >= from) return rule.weekdays.includes(clock.weekday);
  if (clock.minutes < to) {
    const previous = clock.weekday === 1 ? 7 : clock.weekday - 1;
    return rule.weekdays.includes(previous);
  }
  return false;
}

const anyOf = (wanted: readonly string[] | null, value: string) =>
  !wanted?.length || wanted.includes(value);

/** Whether every condition of the rule holds for the ticket. */
export function ruleMatches(
  rule: AssignmentRule,
  ticket: TicketFacts,
): boolean {
  return (
    anyOf(rule.serviceIds, ticket.serviceId) &&
    anyOf(rule.sources, ticket.source) &&
    anyOf(rule.priorities, ticket.priority) &&
    (!rule.tagIds?.length ||
      rule.tagIds.some((id) => ticket.tagIds.includes(id))) &&
    inWindow(rule, ticket.at)
  );
}

/** The first enabled rule, by `sort` then id, whose conditions hold; null when none does. */
export function matchAssignmentRule(
  rules: readonly AssignmentRule[],
  ticket: TicketFacts,
): AssignmentRule | null {
  return (
    [...rules]
      .sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id))
      .find((rule) => rule.enabled && ruleMatches(rule, ticket)) ?? null
  );
}

/** The round-robin counter of a rule, in `supportCounters`. */
export const roundRobinKey = (ruleId: string): string =>
  `assignmentRule:${ruleId}`;

export interface Assignment {
  readonly ownerId: string;
  readonly ruleId: string;
  /** The rule's name when it chose, kept as text: a later rename or deletion leaves the history as it was. */
  readonly ruleName: string;
}

/**
 * Whom the rules give a new ticket, through the caller's transaction; null when the feature is off, no rule matches,
 * or the matching rule's people are all ineligible. A round-robin rule takes the next turn from its counter, an atomic
 * compare-and-set, so concurrent tickets get different turns; the turn counts the rule's whole list, so the order
 * stays stable while someone is skipped.
 */
export async function chooseOwner(
  connection: DatabaseConnection,
  ticket: TicketFacts,
): Promise<Assignment | null> {
  if (!(await readSetting(connection, 'assignment')).values.enabled)
    return null;
  const rules = (
    await connection.query.selectFrom('assignmentRules').selectAll().execute()
  )
    .map(assignmentRuleOf)
    .sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id));
  const rule = matchAssignmentRule(rules, ticket);
  if (!rule) return null;
  const people = rule.assigneeIds;
  const eligible = await activeUsers(connection, people);
  if (!people.some((id) => eligible.has(id))) return null;
  let ownerId: string | undefined;
  if (rule.strategy === 'roundRobin') {
    const turn = await allocateNumber(connection, roundRobinKey(rule.id), 1);
    for (let step = 0; step < people.length && !ownerId; step++) {
      const candidate = people[(turn - 1 + step) % people.length];
      if (eligible.has(candidate)) ownerId = candidate;
    }
  } else if (rule.strategy === 'leastLoad') {
    const candidates = people.filter((id) => eligible.has(id));
    const rows = await connection.query
      .selectFrom('tickets')
      .select((eb) => ['ownerId', eb.fn.countAll<number>().as('count')])
      .where('ownerId', 'in', candidates)
      .where('status', 'in', ['open', 'paused'])
      .groupBy('ownerId')
      .execute();
    const load = new Map(
      rows.map((row) => [str(row.ownerId), Number(row.count)]),
    );
    ownerId = candidates.reduce((best, id) =>
      (load.get(id) ?? 0) < (load.get(best) ?? 0) ? id : best,
    );
  } else ownerId = people.find((id) => eligible.has(id));
  return ownerId ? { ownerId, ruleId: rule.id, ruleName: rule.name } : null;
}

/**
 * Gives a ticket just created without an owner the owner the rules choose, as the system: the owner is written with
 * the version moved on, and an `assigned` activity names the rule, which also tells the new owner in the inbox. Runs
 * in a savepoint: a failure is logged and the ticket is created unassigned.
 */
export async function autoAssign(
  connection: DatabaseConnection,
  ticketId: string,
  ticket: TicketFacts,
): Promise<Assignment | null> {
  try {
    return await connection.transaction(async (savepoint) => {
      const choice = await chooseOwner(savepoint, ticket);
      if (!choice) return null;
      const row = await savepoint.query
        .selectFrom('tickets')
        .select(['lifecycleVersion', 'ownerId'])
        .where('id', '=', ticketId)
        .executeTakeFirst();
      if (!row || row.ownerId) return null;
      if (
        !(await updateTicketIf(
          savepoint,
          ticketId,
          Number(row.lifecycleVersion),
          {
            ownerId: choice.ownerId,
            updatedAt: ticket.at,
          },
        ))
      )
        return null;
      await appendEntry(savepoint, {
        ticketId,
        at: ticket.at,
        type: 'activity',
        actorType: 'system',
        actorId: null,
        action: 'assigned',
        changes: [
          { field: 'ownerId', from: null, to: choice.ownerId },
          { field: 'assignmentRuleId', from: null, to: choice.ruleId },
          { field: 'assignmentRuleName', from: null, to: choice.ruleName },
        ],
      });
      return choice;
    });
  } catch (error) {
    inboxRuntime.current?.warn('Auto-assigning a ticket failed.', {
      ticketId,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
