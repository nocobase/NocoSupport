import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import type {
  DatabaseManager,
  RepositoryPolicy,
  RepositoryRecord,
  ScopedRepository,
} from '@nocobase/db';
import type { z } from 'zod';

import { serviceExpiringDays } from '../../support/settings.js';
import { addDays, localDate } from '../../support/values.js';
import type { CompanyServiceSummary, CompanyTicketStats } from './schemas.js';
import { authorizeAction, type Condition, iso, str } from './shared.js';

// What the company list shows of each company beyond its own fields: its open tickets and its service, each read for
// a whole page in a fixed number of grouped queries, and the ticket counts that order the list by attention.

type TicketStats = z.infer<typeof CompanyTicketStats>;
type ServiceSummary = z.infer<typeof CompanyServiceSummary>;
type Row = Record<string, unknown>;

/** A company's open-ticket counts, for ordering the list. */
export interface OpenTicketRank {
  readonly open: number;
  readonly breached: number;
  readonly atRisk: number;
}

const both =
  (...conditions: readonly (Condition | undefined)[]): Condition =>
  (f) =>
    f.and(
      conditions
        .filter((c): c is Condition => Boolean(c))
        .map((condition) => condition(f)),
    );

const companyIn =
  (ids: readonly string[]): Condition =>
  (f) =>
    f.or(ids.map((id) => f.string('companyId').eq(id)));

/** The ticket states the list counts at `now`, by the same rules as the ticket list's views. */
function ticketConditions(now: Date) {
  const open: Condition = (f) =>
    f.or([f.string('status').eq('pending'), f.string('status').eq('paused')]);
  const breached: Condition = (f) =>
    f.or([
      f.boolean('slaBreached').isTrue(),
      f.and([f.date('slaDueAt').notEmpty(), f.date('slaDueAt').notAfter(now)]),
    ]);
  // Past the warning time and not breached: breached tickets count once, as breached.
  const atRisk: Condition = (f) =>
    f.and([
      f.boolean('slaBreached').isFalse(),
      f.or([f.date('slaDueAt').empty(), f.date('slaDueAt').after(now)]),
      f.date('slaWarnAt').notEmpty(),
      f.date('slaWarnAt').notAfter(now),
    ]);
  return { open, breached, atRisk };
}

/** The `n` of each company in a grouped answer, summed over any further grouping. */
function countsOf(groups: readonly Row[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const group of groups) {
    const id = str(group.companyId);
    counts.set(id, (counts.get(id) ?? 0) + Number(group.n ?? 0));
  }
  return counts;
}

/** A Repository under the caller's policy. */
type Reader = ScopedRepository<Partial<RepositoryRecord>>;

function countBy(
  tickets: Reader,
  filter: Condition,
  by: readonly ['companyId'] | readonly ['companyId', 'priority'] = [
    'companyId',
  ],
): Promise<readonly Row[]> {
  return tickets.groupBy({
    by,
    aggregate: (a) => ({ n: a.count() }),
    filter,
  });
}

/**
 * The open-ticket counts of the given companies, and when their tickets last changed: four grouped queries for the
 * whole page. Null when the caller may not view tickets (`policy` undefined).
 */
export async function ticketStatsOf(
  database: DatabaseManager,
  policy: RepositoryPolicy | undefined,
  companyIds: readonly string[],
  now: Date,
): Promise<Map<string, TicketStats> | null> {
  if (!policy) return null;
  const stats = new Map<string, TicketStats>();
  if (!companyIds.length) return stats;
  const tickets: Reader = database.repository('tickets').withPolicy(policy);
  const { open, breached, atRisk } = ticketConditions(now);
  const scope = companyIn(companyIds);
  const [byPriority, breachedGroups, atRiskGroups, activity] =
    await Promise.all([
      countBy(tickets, both(scope, open), ['companyId', 'priority']),
      countBy(tickets, both(scope, open, breached)),
      countBy(tickets, both(scope, open, atRisk)),
      tickets.groupBy({
        by: ['companyId'],
        aggregate: (a) => ({ at: a.max('updatedAt') }),
        filter: scope,
      }),
    ]);
  const openCounts = countsOf(byPriority);
  const urgentCounts = countsOf(
    byPriority.filter((group) => group.priority === 'urgent'),
  );
  const breachedCounts = countsOf(breachedGroups);
  const atRiskCounts = countsOf(atRiskGroups);
  const lastActivity = new Map(
    activity
      .filter((group) => group.at)
      .map((group) => [str(group.companyId), iso(group.at)]),
  );
  for (const id of companyIds)
    stats.set(id, {
      openTickets: openCounts.get(id) ?? 0,
      breachedTickets: breachedCounts.get(id) ?? 0,
      atRiskTickets: atRiskCounts.get(id) ?? 0,
      urgentTickets: urgentCounts.get(id) ?? 0,
      lastTicketActivityAt: lastActivity.get(id) ?? null,
    });
  return stats;
}

/**
 * Every company with open tickets the caller may view, with its counts: three grouped queries, one row per such
 * company. The list orders these companies by their counts and pages through them before the rest.
 */
export async function openTicketRanks(
  database: DatabaseManager,
  policy: RepositoryPolicy,
  now: Date,
): Promise<Map<string, OpenTicketRank>> {
  const tickets: Reader = database.repository('tickets').withPolicy(policy);
  const { open, breached, atRisk } = ticketConditions(now);
  const [openGroups, breachedGroups, atRiskGroups] = await Promise.all([
    countBy(tickets, open),
    countBy(tickets, both(open, breached)),
    countBy(tickets, both(open, atRisk)),
  ]);
  const breachedCounts = countsOf(breachedGroups);
  const atRiskCounts = countsOf(atRiskGroups);
  const ranks = new Map<string, OpenTicketRank>();
  for (const [id, count] of countsOf(openGroups))
    if (count > 0)
      ranks.set(id, {
        open: count,
        breached: breachedCounts.get(id) ?? 0,
        atRisk: atRiskCounts.get(id) ?? 0,
      });
  return ranks;
}

/** Most in need first: breached, then at risk, then open tickets; `openTickets` looks at the open count alone. */
export function compareRanks(
  sort: 'attention' | 'openTickets',
  a: OpenTicketRank,
  b: OpenTicketRank,
): number {
  if (sort === 'attention')
    return b.breached - a.breached || b.atRisk - a.atRisk || b.open - a.open;
  return b.open - a.open;
}

/**
 * One page of companies ordered by their open tickets: the companies with open tickets come first, ordered by their
 * counts, then the rest, the latest updated first. The counts come through the caller's ticket policy, which a raw
 * query cannot apply, so the ranked companies (only those with open tickets) are ordered here and the rest are paged
 * by the database after them. Three queries, whatever the page.
 */
export async function rankedCompanies(
  companies: Reader,
  where: Condition | undefined,
  ranks: ReadonlyMap<string, OpenTicketRank>,
  by: 'attention' | 'openTickets',
  offset: number,
  limit: number,
): Promise<readonly Row[]> {
  const ranked: readonly Row[] = ranks.size
    ? await companies.findMany({
        filter: both(where, (f) =>
          f.or([...ranks.keys()].map((id) => f.string('id').eq(id))),
        ),
        select: (s) => s.fields('id', 'updatedAt'),
      })
    : [];
  const time = (row: Row) => new Date(iso(row.updatedAt)).getTime();
  const ordered = [...ranked].sort(
    (a, b) =>
      compareRanks(by, ranks.get(str(a.id))!, ranks.get(str(b.id))!) ||
      time(b) - time(a) ||
      str(a.id).localeCompare(str(b.id)),
  );
  const headIds = ordered
    .slice(offset, offset + limit)
    .map((row) => str(row.id));
  const rest = limit - headIds.length;
  const none: readonly Row[] = [];
  const [head, tail] = await Promise.all([
    headIds.length
      ? companies.findMany({
          filter: (f) => f.or(headIds.map((id) => f.string('id').eq(id))),
        })
      : none,
    rest > 0
      ? companies.findMany({
          filter: both(
            where,
            ...ordered.map(
              (row): Condition =>
                (f) =>
                  f.string('id').ne(str(row.id)),
            ),
          ),
          sort: (s) => [s.field('updatedAt').desc(), s.field('id').asc()],
          limit: rest,
          offset: Math.max(0, offset - ordered.length),
        })
      : none,
  ]);
  const byId = new Map(head.map((row) => [str(row.id), row]));
  const first = headIds
    .map((id) => byId.get(id))
    .filter((row): row is Row => Boolean(row));
  return [...first, ...tail];
}

/** A service's urgent resolution target in minutes, from its stored targets; unknown sorts last. */
function urgentResolution(targets: unknown): number {
  let value: unknown = targets;
  if (typeof value === 'string')
    try {
      value = JSON.parse(value);
    } catch {
      return Number.POSITIVE_INFINITY;
    }
  const urgent = (value as { urgent?: { resolution?: unknown } } | null)
    ?.urgent;
  const minutes = Number(urgent?.resolution);
  return Number.isFinite(minutes) ? minutes : Number.POSITIVE_INFINITY;
}

type Term = {
  readonly serviceId: string;
  readonly startDate: string;
  readonly endDate: string;
};

/**
 * Where a company's service stands on `today`, from its terms (`YYYY-MM-DD` dates), and which services that is:
 * those in effect, or for an expired one the latest past term's. `names` orders service ids into their names.
 */
export function serviceSummary(
  terms: readonly Term[],
  today: string,
  expiringDays: number,
  names: (serviceIds: readonly string[]) => string[] = () => [],
): ServiceSummary {
  const current = terms.filter(
    (term) => term.startDate <= today && term.endDate >= today,
  );
  if (current.length) {
    let end = current.reduce(
      (latest, term) => (term.endDate > latest ? term.endDate : latest),
      current[0].endDate,
    );
    // A renewal that starts by the next day carries the service on: the covered time ends where the chain does.
    for (;;) {
      const next = terms.find(
        (term) => term.startDate <= addDays(end, 1) && term.endDate > end,
      );
      if (!next) break;
      end = next.endDate;
    }
    return {
      state: end <= addDays(today, expiringDays) ? 'expiring' : 'active',
      endsAt: end,
      services: names([...new Set(current.map((term) => term.serviceId))]),
    };
  }
  const past = terms.filter((term) => term.endDate < today);
  if (past.length) {
    const endsAt = past.reduce(
      (latest, term) => (term.endDate > latest ? term.endDate : latest),
      past[0].endDate,
    );
    return {
      state: 'expired',
      endsAt,
      services: names([
        ...new Set(
          past
            .filter((term) => term.endDate === endsAt)
            .map((term) => term.serviceId),
        ),
      ]),
    };
  }
  return { state: 'none', endsAt: null, services: [] };
}

/** Each company's service summary, in one query for the page; null when the caller may not view company services. */
export async function serviceSummariesOf(
  database: DatabaseManager,
  authz: AuthorizationContext,
  companyIds: readonly string[],
): Promise<Map<string, ServiceSummary> | null> {
  const result = await authorizeAction(
    authz,
    { resource: 'support.companyServices', action: 'view' },
    ['companyServices'],
  );
  if (!result.policies) return null;
  const summaries = new Map<string, ServiceSummary>();
  if (!companyIds.length) return summaries;
  const [rows, expiringDays] = await Promise.all([
    database
      .repository('companyServices')
      .withPolicy(result.policies.companyServices)
      .findMany({
        filter: companyIn(companyIds),
        select: (s) =>
          s.fields('companyId', 'serviceId', 'startDate', 'endDate'),
      }),
    serviceExpiringDays(database.connection()),
  ]);
  // The services' names, the strictest first: the shortest urgent resolution target leads, as the higher tier.
  const serviceIds = [
    ...new Set((rows as readonly Row[]).map((row) => str(row.serviceId))),
  ];
  const services = serviceIds.length
    ? ((await database
        .connection()
        .query.selectFrom('services')
        .select(['id', 'name', 'targets', 'sort'])
        .where('id', 'in', serviceIds)
        .execute()) as readonly Row[])
    : [];
  const rank = new Map(
    services.map((service) => [
      str(service.id),
      {
        name: str(service.name),
        urgent: urgentResolution(service.targets),
        sort: Number(service.sort ?? 0),
      },
    ]),
  );
  const names = (ids: readonly string[]): string[] =>
    ids
      .map((id) => rank.get(id))
      .filter((service): service is NonNullable<typeof service> =>
        Boolean(service),
      )
      .sort((a, b) => a.urgent - b.urgent || a.sort - b.sort)
      .map((service) => service.name);
  const terms = new Map<string, Term[]>();
  for (const row of rows as readonly Row[]) {
    const id = str(row.companyId);
    const list = terms.get(id) ?? [];
    list.push({
      serviceId: str(row.serviceId),
      startDate: str(row.startDate).slice(0, 10),
      endDate: str(row.endDate).slice(0, 10),
    });
    terms.set(id, list);
  }
  const today = localDate();
  for (const id of companyIds)
    summaries.set(
      id,
      serviceSummary(terms.get(id) ?? [], today, expiringDays, names),
    );
  return summaries;
}
