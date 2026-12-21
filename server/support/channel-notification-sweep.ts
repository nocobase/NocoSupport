// The time-based channel notifications: an unfinished ticket's SLA timer going past its due time (`ticketSlaBreached`),
// and an unfinished ticket still without an owner some minutes after it was created (`ticketUnassigned`). Unlike a new
// ticket, nothing happens at that moment for the business to announce, so they are found by
// `sweepChannelNotifications`, which the support reminders' scheduled task runs every five minutes
// (server/providers/inbox.ts).
//
// Each fact is posted once per rule: the rule's transaction looks up what it already sent in
// `channelNotificationSends` and records the new facts, and they are sent once it commits. A send that fails is logged
// and stays recorded, so it is not tried again. Due times further back than the reminders' lookback are not announced,
// so a rule added or switched on later does not post the old ones. The demo dataset's tickets are posted to the demo's own
// channel only, never to one of the installation's. See .agents/rules/channel-notifications.md.

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';

import { DEMO_SLACK_CHANNEL_ID } from '../providers/support-slack/demo-gateway.js';
import {
  channelNotificationKey,
  eventMark,
  whoLine,
  channelMessages,
  RULES_TABLE,
  SENDS_TABLE,
  ticketFactMessage,
  UNASSIGNED_DELAY,
  type ChannelNotificationRuntime,
  type RuleTarget,
} from './channel-notifications.js';
import { allTicketsPath } from './paths.js';
import { slaView } from './sla.js';
import { slaPolicyOfRow, slaRecordOf, toDate } from './ticket-rows.js';
import { userNames } from './tickets.js';

/** A due time further back than this is not announced: the support reminders' own lookback. */
export const CHANNEL_SWEEP_LOOKBACK_MS = 24 * 3600_000;
const MINUTE_MS = 60_000;
/** The most tickets one sweep looks at per event. */
const TICKET_LIMIT = 1000;
const CHUNK = 200;

const TIMERS = ['firstResponse', 'nextResponse', 'resolution'] as const;
type Timer = (typeof TIMERS)[number];

type SweptEvent = 'ticketSlaBreached' | 'ticketUnassigned';
const SWEPT_EVENTS: readonly SweptEvent[] = [
  'ticketSlaBreached',
  'ticketUnassigned',
];

export interface ChannelNotificationSweepResult {
  /** The rules the sweep looked for, enabled and with a swept event. */
  readonly rules: number;
  /** New SLA breaches recorded, one per rule. */
  readonly slaBreaches: number;
  /** New unassigned tickets recorded, one per rule. */
  readonly unassigned: number;
  readonly sent: number;
  /** Sends that threw, logged; the fact stays recorded. */
  readonly failed: number;
}

interface SweptRule extends RuleTarget {
  readonly event: SweptEvent;
  readonly delayMinutes: number;
}

interface TicketFacts {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly companyId: string | null;
  readonly contactId: string | null;
  readonly ownerId: string | null;
  /** The zone of the ticket's service hours, for a due time in a message; null for the server's own. */
  readonly timezone: string | null;
}

interface Fact {
  /** What `channelNotificationSends` records: the ticket, and for a breach its timer and due time. */
  readonly key: string;
  readonly ticket: TicketFacts;
  readonly breach?: { readonly timer: Timer; readonly dueAt: Date };
  /** For an unassigned ticket: the rule's minutes. */
  readonly minutes?: number;
}

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const failure = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const chunks = <T>(items: readonly T[]): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK)
    out.push(items.slice(i, i + CHUNK));
  return out;
};

function ticketOf(row: Record<string, unknown>): TicketFacts {
  return {
    id: str(row.id),
    number: Number(row.number),
    title: str(row.title),
    companyId: row.companyId ? str(row.companyId) : null,
    contactId: row.contactId ? str(row.contactId) : null,
    ownerId: row.ownerId ? str(row.ownerId) : null,
    timezone: slaPolicyOfRow(row)?.timezone ?? null,
  };
}

/**
 * The SLA breaches of unfinished tickets, owned or not: each running timer past its due time, once per ticket, timer
 * and due time (a recomputed due time is a new fact), within the lookback. A breached running timer makes the stored
 * `slaDueAt` (the earliest open due time) due, and its own stored due time is in the lookback, so the query reads only
 * those tickets; `slaView` decides, as the inbox's reminders do.
 */
async function breaches(
  connection: DatabaseConnection,
  now: Date,
): Promise<Fact[]> {
  const since = new Date(now.getTime() - CHANNEL_SWEEP_LOOKBACK_MS);
  const rows = await connection.query
    .selectFrom('tickets')
    .selectAll()
    .where('status', '!=', 'done')
    .where('slaDueAt', 'is not', null)
    .where('slaDueAt', '<=', now)
    .where((eb) =>
      eb.or(
        (
          [
            'firstResponseDueAt',
            'nextResponseDueAt',
            'resolutionDueAt',
          ] as const
        ).map((column) =>
          eb.and([eb(column, '>=', since), eb(column, '<=', now)]),
        ),
      ),
    )
    .orderBy('slaDueAt', 'asc')
    .limit(TICKET_LIMIT)
    .execute();
  const facts: Fact[] = [];
  for (const row of rows) {
    const view = slaView(slaPolicyOfRow(row), slaRecordOf(row), now);
    const ticket = ticketOf(row);
    for (const timer of TIMERS) {
      const state = view.timers[timer];
      if (state.state !== 'breached' || state.at !== null || !state.dueAt)
        continue;
      const dueAt = new Date(state.dueAt);
      if (now.getTime() - dueAt.getTime() > CHANNEL_SWEEP_LOOKBACK_MS) continue;
      facts.push({
        key: `${ticket.id}:${timer}:${state.dueAt}`,
        ticket,
        breach: { timer, dueAt },
      });
    }
  }
  return facts;
}

/**
 * The unfinished tickets without an owner whose creation is at least the fewest minutes a rule waits ago, and not
 * further back than the most minutes a rule waits plus the lookback; each rule then keeps its own.
 */
async function ownerless(
  connection: DatabaseConnection,
  rules: readonly SweptRule[],
  now: Date,
): Promise<{ ticket: TicketFacts; createdAt: Date }[]> {
  const delays = rules.map((rule) => rule.delayMinutes);
  const rows = await connection.query
    .selectFrom('tickets')
    .select([
      'id',
      'number',
      'title',
      'companyId',
      'contactId',
      'ownerId',
      'createdAt',
    ])
    .where('status', '!=', 'done')
    .where('ownerId', 'is', null)
    .where(
      'createdAt',
      '<=',
      new Date(now.getTime() - Math.min(...delays) * MINUTE_MS),
    )
    .where(
      'createdAt',
      '>=',
      new Date(
        now.getTime() -
          Math.max(...delays) * MINUTE_MS -
          CHANNEL_SWEEP_LOOKBACK_MS,
      ),
    )
    .orderBy('createdAt', 'asc')
    .limit(TICKET_LIMIT)
    .execute();
  return rows.flatMap((row) => {
    const createdAt = toDate(row.createdAt);
    return createdAt ? [{ ticket: ticketOf(row), createdAt }] : [];
  });
}

/** The demo dataset's tickets (`supportDemoRecords`), a couple of hundred at most. */
async function demoTicketIds(
  connection: DatabaseConnection,
): Promise<ReadonlySet<string>> {
  const rows = await connection.query
    .selectFrom('supportDemoRecords')
    .select('recordId')
    .where('collection', '=', 'tickets')
    .execute();
  return new Set(rows.map((row) => str(row.recordId)));
}

/** The facts a rule has not recorded yet, recorded now in one transaction: what it decides to send. */
async function claim(
  connection: DatabaseConnection,
  ruleId: string,
  facts: readonly Fact[],
): Promise<Fact[]> {
  if (!facts.length) return [];
  return connection.transaction(async (transaction) => {
    const sent = new Set<string>();
    for (const keys of chunks(facts.map((fact) => fact.key)))
      for (const row of await transaction.query
        .selectFrom(SENDS_TABLE)
        .select('factKey')
        .where('ruleId', '=', ruleId)
        .where('factKey', 'in', keys)
        .execute())
        sent.add(str(row.factKey));
    const fresh = facts.filter((fact) => !sent.has(fact.key));
    const createdAt = new Date();
    for (const batch of chunks(fresh))
      await transaction.query
        .insertInto(SENDS_TABLE)
        .values(
          batch.map((fact) => ({
            id: randomUUID(),
            ruleId,
            factKey: fact.key,
            notificationId: null,
            createdAt,
          })),
        )
        .execute();
    return fresh;
  });
}

/** A due time as a channel reads it, in the ticket's service hours' zone or the server's. */
function formatDue(at: Date, locale: string, zone: string | null): string {
  const options: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  };
  try {
    return new Intl.DateTimeFormat(
      locale,
      zone ? { ...options, timeZone: zone } : options,
    ).format(at);
  } catch {
    return new Intl.DateTimeFormat(undefined, options).format(at);
  }
}

/**
 * Finds the SLA breaches and the unassigned tickets the enabled rules post, records each new one per rule and sends it
 * after its rule's transaction commits. A rule or a send that fails is logged and the rest go on. Does nothing beyond
 * one query when no enabled rule has one of these events.
 */
export async function sweepChannelNotifications(
  runtime: ChannelNotificationRuntime,
  now: Date = new Date(),
): Promise<ChannelNotificationSweepResult> {
  const root = runtime.connection();
  const rules: SweptRule[] = (
    await root.query
      .selectFrom(RULES_TABLE)
      .select(['id', 'event', 'connectionId', 'channelId', 'delayMinutes'])
      .where('enabled', '=', true)
      .where('event', 'in', [...SWEPT_EVENTS])
      .orderBy('createdAt', 'asc')
      .execute()
  ).map((row) => ({
    id: str(row.id),
    event: str(row.event) as SweptEvent,
    connectionId: str(row.connectionId),
    channelId: row.channelId ? str(row.channelId) : null,
    delayMinutes:
      row.delayMinutes === null || row.delayMinutes === undefined
        ? UNASSIGNED_DELAY.default
        : Number(row.delayMinutes),
  }));
  const result = {
    rules: rules.length,
    slaBreaches: 0,
    unassigned: 0,
    sent: 0,
    failed: 0,
  };
  if (!rules.length) return result;

  const slaRules = rules.filter((rule) => rule.event === 'ticketSlaBreached');
  const unassignedRules = rules.filter(
    (rule) => rule.event === 'ticketUnassigned',
  );
  const breached = slaRules.length ? await breaches(root, now) : [];
  const waiting = unassignedRules.length
    ? await ownerless(root, unassignedRules, now)
    : [];

  const demoTickets =
    breached.length || waiting.length
      ? await demoTicketIds(root)
      : new Set<string>();

  // Each rule's new facts, recorded in its own transaction.
  const claimed: { rule: SweptRule; facts: Fact[] }[] = [];
  for (const rule of rules) {
    const found =
      rule.event === 'ticketSlaBreached'
        ? breached
        : waiting.flatMap(({ ticket, createdAt }) => {
            const reached = createdAt.getTime() + rule.delayMinutes * MINUTE_MS;
            if (reached > now.getTime()) return [];
            if (now.getTime() - reached > CHANNEL_SWEEP_LOOKBACK_MS) return [];
            return [{ key: ticket.id, ticket, minutes: rule.delayMinutes }];
          });
    // The demo's tickets are no news to the team: only the demo's made-up channel, which reaches no one, takes them.
    const candidates =
      rule.channelId === DEMO_SLACK_CHANNEL_ID
        ? found
        : found.filter((fact) => !demoTickets.has(fact.ticket.id));
    try {
      const facts = await claim(root, rule.id, candidates);
      if (!facts.length) continue;
      claimed.push({ rule, facts });
      if (rule.event === 'ticketSlaBreached')
        result.slaBreaches += facts.length;
      else result.unassigned += facts.length;
    } catch (error) {
      runtime.warn('Recording channel notifications for a rule failed.', {
        ruleId: rule.id,
        event: rule.event,
        error: failure(error),
      });
    }
  }
  if (!claimed.length) return result;

  // What the messages name: the companies and the owners.
  const tickets = claimed.flatMap(({ facts }) =>
    facts.map((fact) => fact.ticket),
  );
  const companyIds = [
    ...new Set(tickets.map((ticket) => ticket.companyId).filter(Boolean)),
  ] as string[];
  const companies = new Map<string, string>();
  for (const ids of chunks(companyIds))
    for (const row of await root.query
      .selectFrom('companies')
      .select(['id', 'name'])
      .where('id', 'in', ids)
      .execute())
      companies.set(str(row.id), str(row.name));
  const contactIds = [
    ...new Set(tickets.map((ticket) => ticket.contactId).filter(Boolean)),
  ] as string[];
  const contacts = new Map<string, string>();
  for (const ids of chunks(contactIds))
    for (const row of await root.query
      .selectFrom('contacts')
      .select(['id', 'name'])
      .where('id', 'in', ids)
      .execute())
      contacts.set(str(row.id), str(row.name));
  const owners = await userNames(
    root,
    tickets.map((ticket) => ticket.ownerId).filter(Boolean),
  );
  const text = await runtime.language();
  const { locale } = text;

  for (const { rule, facts } of claimed)
    for (const fact of facts) {
      const { ticket } = fact;
      const who = whoLine(
        ticket.companyId ? companies.get(ticket.companyId) : null,
        ticket.contactId ? contacts.get(ticket.contactId) : null,
      );
      const lines = fact.breach
        ? [
            text.t('channelNotifications.slaBreached.content', {
              timer: text.t(`channelNotifications.timers.${fact.breach.timer}`),
              dueAt: formatDue(fact.breach.dueAt, locale, ticket.timezone),
            }),
            ticket.ownerId
              ? text.t('channelNotifications.owner', {
                  name:
                    owners.get(ticket.ownerId)?.name ||
                    text.t('channelNotifications.unknownOwner'),
                })
              : text.t('channelNotifications.noOwner'),
          ]
        : [
            text.t('channelNotifications.unassigned.content', {
              minutes: fact.minutes ?? rule.delayMinutes,
            }),
          ];
      let notificationId: string;
      try {
        const sent = await runtime.send({
          idempotencyKey: channelNotificationKey(rule.event, rule.id, fact.key),
          source: { type: 'ticket', referenceId: ticket.id },
          messages: channelMessages(
            ticketFactMessage(
              ticket,
              lines,
              rule,
              runtime.link(allTicketsPath(ticket.id)),
              eventMark(rule.event, text, who),
            ),
            rule.event,
            text.t('channelNotifications.open'),
          ),
        });
        notificationId = sent.notificationId;
        result.sent += 1;
      } catch (error) {
        result.failed += 1;
        runtime.warn('Posting a ticket to a chat channel failed.', {
          event: rule.event,
          ruleId: rule.id,
          connectionId: rule.connectionId,
          ticketId: ticket.id,
          fact: fact.key,
          error: failure(error),
        });
        continue;
      }
      try {
        await root.query
          .updateTable(SENDS_TABLE)
          .set({ notificationId })
          .where('ruleId', '=', rule.id)
          .where('factKey', '=', fact.key)
          .execute();
      } catch (error) {
        runtime.warn('Recording a channel notification’s id failed.', {
          ruleId: rule.id,
          fact: fact.key,
          error: failure(error),
        });
      }
    }
  return result;
}
