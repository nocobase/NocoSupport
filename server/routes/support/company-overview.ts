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
  /** When the company's tickets last changed, in milliseconds; 0 where not read. */
  readonly last: number;
}

export type RankedSort = 'attention' | 'openTickets' | 'lastTicketActivity';

const both =
  (...conditions: readonly (Condition | undefined)[]): Condition =>
  (f) =>
    f.and(
      conditions
        .filter((c): c is Condition => Boolean(c))
        .map((condition) => condition(f)),
    );

/** Who tickets are counted for: their company, or the contact who raised them. */
type TicketKey = 'companyId' | 'contactId';

const keyIn =
  (key: TicketKey, ids: readonly string[]): Condition =>
  (f) =>
    f.or(ids.map((id) => f.string(key).eq(id)));

/** The ticket states the list counts at `now`, by the same rules as the ticket list's views. */
function ticketConditions(now: Date) {
  const open: Condition = (f) =>
    f.or([f.string('status').eq('open'), f.string('status').eq('paused')]);
  // Only ever asked of open tickets, which stand by what is still overdue: a reply given late is over.
  const breached: Condition = (f) =>
    f.and([f.date('slaDueAt').notEmpty(), f.date('slaDueAt').notAfter(now)]);
  // Past the warning time and not breached: breached tickets count once, as breached.
  const atRisk: Condition = (f) =>
    f.and([
      f.or([f.date('slaDueAt').empty(), f.date('slaDueAt').after(now)]),
      f.date('slaWarnAt').notEmpty(),
      f.date('slaWarnAt').notAfter(now),
    ]);
  return { open, breached, atRisk };
}

/** The `n` of each company (or contact, by `key`) in a grouped answer, summed over any further grouping. */
function countsOf(
  groups: readonly Row[],
  key: TicketKey = 'companyId',
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const group of groups) {
    const id = str(group[key]);
    counts.set(id, (counts.get(id) ?? 0) + Number(group.n ?? 0));
  }
  return counts;
}

/** A Repository under the caller's policy. */
type Reader = ScopedRepository<Partial<RepositoryRecord>>;

function countBy(
  tickets: Reader,
  filter: Condition,
  by: readonly [TicketKey] | readonly [TicketKey, 'priority'] = ['companyId'],
): Promise<readonly Row[]> {
  return tickets.groupBy({
    by,
    aggregate: (a) => ({ n: a.count() }),
    filter,
  });
}

/**
 * The open-ticket counts of the given companies, and when their tickets last changed: four grouped queries for the
 * whole page. By `key` `contactId`, the same of the given contacts, counting the tickets each raised. Null when the
 * caller may not view tickets (`policy` undefined).
 */
export async function ticketStatsOf(
  database: DatabaseManager,
  policy: RepositoryPolicy | undefined,
  ids: readonly string[],
  now: Date,
  key: TicketKey = 'companyId',
): Promise<Map<string, TicketStats> | null> {
  if (!policy) return null;
  const stats = new Map<string, TicketStats>();
  if (!ids.length) return stats;
  const tickets: Reader = database.repository('tickets').withPolicy(policy);
  const { open, breached, atRisk } = ticketConditions(now);
  const scope = keyIn(key, ids);
  const [byPriority, breachedGroups, atRiskGroups, activity] =
    await Promise.all([
      countBy(tickets, both(scope, open), [key, 'priority']),
      countBy(tickets, both(scope, open, breached), [key]),
      countBy(tickets, both(scope, open, atRisk), [key]),
      tickets.groupBy({
        by: [key],
        aggregate: (a) => ({ at: a.max('updatedAt') }),
        filter: scope,
      }),
    ]);
  const openCounts = countsOf(byPriority, key);
  const urgentCounts = countsOf(
    byPriority.filter((group) => group.priority === 'urgent'),
    key,
  );
  const breachedCounts = countsOf(breachedGroups, key);
  const atRiskCounts = countsOf(atRiskGroups, key);
  const lastActivity = new Map(
    activity
      .filter((group) => group.at)
      .map((group) => [str(group[key]), iso(group.at)]),
  );
  for (const id of ids)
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
        last: 0,
      });
  return ranks;
}

/**
 * Every company with tickets the caller may view, done ones included, with when they last changed: one grouped query.
 * The list orders these companies by that time and pages through them before the rest.
 */
export async function ticketActivityRanks(
  database: DatabaseManager,
  policy: RepositoryPolicy,
): Promise<Map<string, OpenTicketRank>> {
  const tickets: Reader = database.repository('tickets').withPolicy(policy);
  const groups = await tickets.groupBy({
    by: ['companyId'],
    aggregate: (a) => ({ at: a.max('updatedAt') }),
  });
  const ranks = new Map<string, OpenTicketRank>();
  for (const group of groups)
    if (group.companyId && group.at)
      ranks.set(str(group.companyId), {
        open: 0,
        breached: 0,
        atRisk: 0,
        last: new Date(iso(group.at)).getTime(),
      });
  return ranks;
}

/** Most in need first: breached, then at risk, then open tickets; `openTickets` looks at the open count alone. */
export function compareRanks(
  sort: RankedSort,
  a: OpenTicketRank,
  b: OpenTicketRank,
): number {
  if (sort === 'lastTicketActivity') return b.last - a.last;
  if (sort === 'attention')
    return b.breached - a.breached || b.atRisk - a.atRisk || b.open - a.open;
  return b.open - a.open;
}

/**
 * One page of companies ordered by their tickets (`by`). Descending, the companies with ranked tickets come first,
 * ordered by their counts or times, then the rest, the latest updated first; ascending is that order reversed, the
 * rest first. The counts come through the caller's ticket policy, which a raw query cannot apply, so the ranked
 * companies are ordered here and the rest are paged by the database beside them. At most four queries, whatever the
 * page.
 */
export async function rankedCompanies(
  companies: Reader,
  where: Condition | undefined,
  ranks: ReadonlyMap<string, OpenTicketRank>,
  by: RankedSort,
  order: 'asc' | 'desc',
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
  const rest = both(
    where,
    ...ordered.map(
      (row): Condition =>
        (f) =>
          f.string('id').ne(str(row.id)),
    ),
  );
  const none: readonly Row[] = [];
  const byIds = async (ids: readonly string[]): Promise<readonly Row[]> => {
    if (!ids.length) return none;
    const rows = await companies.findMany({
      filter: (f) => f.or(ids.map((id) => f.string('id').eq(id))),
    });
    const byId = new Map<string, Row>(
      (rows as readonly Row[]).map((row) => [str(row.id), row]),
    );
    return ids.flatMap((id) => {
      const row = byId.get(id);
      return row ? [row] : [];
    });
  };

  if (order === 'asc') {
    // Reversed: the rest first, the earliest updated first, then the ranked companies from the least.
    const restCount = await companies.count({ filter: rest });
    const restRows =
      offset < restCount
        ? await companies.findMany({
            filter: rest,
            sort: (s) => [s.field('updatedAt').asc(), s.field('id').desc()],
            limit,
            offset,
          })
        : none;
    const left = limit - restRows.length;
    const start = Math.max(0, offset - restCount);
    const headIds = [...ordered]
      .reverse()
      .slice(start, start + left)
      .map((row) => str(row.id));
    return [...restRows, ...(left > 0 ? await byIds(headIds) : none)];
  }

  const headIds = ordered
    .slice(offset, offset + limit)
    .map((row) => str(row.id));
  const left = limit - headIds.length;
  const [first, tail] = await Promise.all([
    byIds(headIds),
    left > 0
      ? companies.findMany({
          filter: rest,
          sort: (s) => [s.field('updatedAt').desc(), s.field('id').asc()],
          limit: left,
          offset: Math.max(0, offset - ordered.length),
        })
      : none,
  ]);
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

/**
 * The companies whose service stands at `state` today, as a list condition; null when the caller may not view company
 * services. Every term is read and summed up here: the state follows renewals, which a query cannot follow, and a
 * catalog of companies is small enough to read whole.
 */
export async function serviceStateCondition(
  database: DatabaseManager,
  authz: AuthorizationContext,
  state: ServiceSummary['state'],
): Promise<Condition | null> {
  const result = await authorizeAction(
    authz,
    { resource: 'support.companyServices', action: 'view' },
    ['companyServices'],
  );
  if (!result.policies) return null;
  const [rows, expiringDays] = await Promise.all([
    database
      .repository('companyServices')
      .withPolicy(result.policies.companyServices)
      .findMany({
        select: (s) =>
          s.fields('companyId', 'serviceId', 'startDate', 'endDate'),
      }),
    serviceExpiringDays(database.connection()),
  ]);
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
  const states = [...terms].map(
    ([id, list]) =>
      [id, serviceSummary(list, today, expiringDays).state] as const,
  );
  if (state === 'none') {
    // Without terms, or with only terms yet to start.
    const served = states
      .filter(([, current]) => current !== 'none')
      .map(([id]) => id);
    return (f) =>
      served.length
        ? f.and(served.map((id) => f.string('id').ne(id)))
        : f.string('id').ne('');
  }
  const matched = states
    .filter(([, current]) => current === state)
    .map(([id]) => id);
  // No company id is empty: with none matched, nothing is.
  return (f) =>
    matched.length
      ? f.or(matched.map((id) => f.string('id').eq(id)))
      : f.string('id').eq('');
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
        filter: keyIn('companyId', companyIds),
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

/**
 * One page of companies ordered by their owner's name, as Chinese readers order names (by pinyin), then the latest
 * updated first; `desc` reverses the owners. The database cannot order by pinyin, but a company's owner is one of a
 * few colleagues: their companies are counted per owner, the owners ordered here, and the page read owner by owner
 * from the database. Two queries, then one per owner the page reaches into.
 */
export async function companiesByOwner(
  companies: Reader,
  where: Condition | undefined,
  ownerNames: (ids: readonly string[]) => Promise<ReadonlyMap<string, string>>,
  order: 'asc' | 'desc',
  offset: number,
  limit: number,
): Promise<readonly Row[]> {
  const groups = (await companies.groupBy({
    by: ['ownerId'],
    aggregate: (a) => ({ n: a.count() }),
    filter: where,
  })) as readonly Row[];
  const names = await ownerNames(groups.map((group) => str(group.ownerId)));
  const collator = new Intl.Collator('zh-CN');
  const owners = groups
    .map((group) => ({
      id: str(group.ownerId),
      name: names.get(str(group.ownerId)) ?? '',
      count: Number(group.n ?? 0),
    }))
    .sort(
      (a, b) =>
        // A missing name sorts last either way.
        Number(!a.name) - Number(!b.name) ||
        (order === 'desc' ? -1 : 1) * collator.compare(a.name, b.name) ||
        a.id.localeCompare(b.id),
    );
  const page: Row[] = [];
  let skip = offset;
  for (const owner of owners) {
    if (page.length >= limit) break;
    if (skip >= owner.count) {
      skip -= owner.count;
      continue;
    }
    const rows = await companies.findMany({
      filter: both(where, (f) => f.string('ownerId').eq(owner.id)),
      sort: (s) => [s.field('updatedAt').desc(), s.field('id').asc()],
      limit: limit - page.length,
      offset: skip,
    });
    page.push(...(rows as readonly Row[]));
    skip = 0;
  }
  return page;
}
