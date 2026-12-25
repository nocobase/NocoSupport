import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { RepositorySort } from '@nocobase/repository-input';
import type { Knex } from 'knex';
import { z } from 'zod';
import { allOf, str, type Condition } from '../routes/support/shared.js';
import type { ListTicketsQuery } from '../routes/support/ticket-schemas.js';
import { startOfLocalDay } from '../support/sla.js';
import { ticketSummaries } from '../support/tickets.js';
import { addDays, PRIORITIES, TICKET_STATES } from '../support/values.js';
import { derived } from './support-query.js';

type Row = Record<string, unknown>;
type Sort = RepositorySort<Row>;

/** The part of a policy-bound Repository a paged list needs. */
export interface PagedReader {
  count(options: { filter?: Condition }): Promise<number>;
  findMany(options: {
    filter?: Condition;
    sort: Sort;
    limit: number;
    offset: number;
  }): Promise<Row[]>;
}
interface Bucket {
  where: Condition | undefined;
  sort: Sort;
}

const and = (
  conditions: readonly (Condition | false | undefined | null | '')[],
) => allOf(conditions).filter;

/**
 * Pages through `buckets` as if they were one list in that order: counts each, then reads only the rows the page
 * needs. A fixed number of queries, so an order that SQL cannot express on one column still pages in the database.
 */
async function pageBuckets(
  repository: PagedReader,
  buckets: readonly Bucket[],
  page: number,
  pageSize: number,
): Promise<{ rows: Row[]; total: number }> {
  const counts = await Promise.all(
    buckets.map((bucket) =>
      repository.count(bucket.where ? { filter: bucket.where } : {}),
    ),
  );
  const total = counts.reduce((sum, count) => sum + count, 0);
  let offset = (page - 1) * pageSize;
  let remaining = pageSize;
  const reads: Promise<Row[]>[] = [];
  for (const [index, bucket] of buckets.entries()) {
    const count = counts[index];
    if (remaining <= 0) break;
    if (offset >= count) {
      offset -= count;
      continue;
    }
    const take = Math.min(remaining, count - offset);
    reads.push(
      repository.findMany({
        ...(bucket.where ? { filter: bucket.where } : {}),
        sort: bucket.sort,
        limit: take,
        offset,
      }),
    );
    remaining -= take;
    offset = 0;
  }
  return { rows: (await Promise.all(reads)).flat(), total };
}
/** The most numbers a search by part of one looks among, newest first. */
const NUMBER_MATCHES = 500;

type Query = z.infer<typeof ListTicketsQuery>;
async function matchingNumbers(db: DatabaseConnection, digits: string) {
  const client = await db.client<Knex>();
  const source = derived(
    client,
    db.query.selectFrom('tickets').select('number as num'),
    'numbers',
  );
  // The exact number must survive the cap even if 500 newer numbers contain it.
  const rows = await client
    .from(source)
    .whereRaw(
      db.dialect === 'mysql'
        ? 'cast(num as char) like ?'
        : 'cast(num as text) like ?',
      ['%' + digits + '%'],
    )
    .orderByRaw('case when num = ? then 0 else 1 end', [Number(digits)])
    .orderBy('num', 'desc')
    .limit(NUMBER_MATCHES)
    .pluck<(string | number)[]>('num');
  return rows.map(Number);
}
function dateFilters(query: Query): Parameters<typeof and>[0] {
  const createdFrom = query.createdFrom
    ? query.createdFrom.length === 10
      ? startOfLocalDay(query.createdFrom, query.timezone)
      : new Date(query.createdFrom)
    : undefined;
  const createdBefore = query.createdTo
    ? query.createdTo.length === 10
      ? startOfLocalDay(addDays(query.createdTo, 1), query.timezone)
      : undefined
    : undefined;
  const createdUntil =
    query.createdTo && query.createdTo.length !== 10
      ? new Date(query.createdTo)
      : undefined;

  return [
    createdFrom && ((f) => f.date('createdAt').notBefore(createdFrom)),
    createdBefore && ((f) => f.date('createdAt').before(createdBefore)),
    createdUntil && ((f) => f.date('createdAt').notAfter(createdUntil)),
  ];
}
function fieldFilters(query: Query): Parameters<typeof and>[0] {
  return [
    query.substatusId &&
      ((f) => f.string('substatusId').eq(query.substatusId!)),
    query.priority && ((f) => f.string('priority').eq(query.priority!)),
    query.ownerId &&
      query.view !== 'unassigned' &&
      ((f) =>
        query.ownerId === 'none'
          ? f.string('ownerId').empty()
          : f.string('ownerId').eq(query.ownerId!)),
    query.companyId && ((f) => f.string('companyId').eq(query.companyId!)),
    query.contactId && ((f) => f.string('contactId').eq(query.contactId!)),
    query.serviceId && ((f) => f.string('serviceId').eq(query.serviceId!)),
    query.source && ((f) => f.string('source').eq(query.source!)),
    query.tagId &&
      ((f) =>
        f
          .relation('tagLinks')
          .some((link) => link.string('tagId').eq(query.tagId!))),
  ];
}
export async function ticketList(
  database: DatabaseManager,
  repository: PagedReader,
  query: Query,
  me: string,
  now: Date,
) {
  const unfinished: Condition = (f) =>
    f.or([f.string('status').eq('open'), f.string('status').eq('paused')]);
  // As `storedSlaStatus` says it: an unfinished ticket by what is still overdue, a reply given late being over; a done one
  // by whether it kept to its targets.
  const breached: Condition = (f) =>
    f.or([
      f.and([f.string('status').eq('done'), f.boolean('slaBreached').isTrue()]),
      f.and([f.date('slaDueAt').notEmpty(), f.date('slaDueAt').notAfter(now)]),
    ]);
  // Only ever asked of unfinished tickets: a done one has no due time, and nothing to warn of.
  const notBreached: Condition = (f) =>
    f.or([f.date('slaDueAt').empty(), f.date('slaDueAt').after(now)]);
  const warning: Condition = (f) =>
    f.and([f.date('slaWarnAt').notEmpty(), f.date('slaWarnAt').notAfter(now)]);
  const quiet: Condition = (f) =>
    f.and([
      notBreached(f),
      f.or([f.date('slaWarnAt').empty(), f.date('slaWarnAt').after(now)]),
    ]);

  // The customer is waiting for a reply, whether or not an SLA times it.
  const awaitingReply: Condition = (f) =>
    f.or([
      f.date('firstRespondedAt').empty(),
      f.date('nextResponseStartedAt').notEmpty(),
    ]);

  const owner: Condition = (f) => f.string('ownerId').eq(me);
  const participant: Condition = (f) =>
    f.relation('participantLinks').some((link) => link.string('userId').eq(me));

  const queueStatus = () => {
    const statusFilter: Condition | undefined =
      query.status === 'unfinished'
        ? unfinished
        : query.status
          ? (f) => f.string('status').eq(query.status!)
          : undefined;
    // Queues of work leave done tickets out unless a status is asked for.
    const defaultStatus: Condition | undefined =
      statusFilter ??
      ((query.view === 'mine' && query.includeDone !== 'true') ||
      query.view === 'warning' ||
      query.view === 'breached' ||
      query.view === 'awaitingReply'
        ? unfinished
        : undefined);

    return defaultStatus;
  };
  const queueFilters = (): Parameters<typeof and>[0] => {
    return [
      queueStatus(),
      (query.view === 'mine' || query.mine === 'true' || query.role) &&
        (query.role === 'owner'
          ? owner
          : query.role === 'participant'
            ? participant
            : (f) => f.or([owner(f), participant(f)])),
      query.view === 'unassigned' && ((f) => f.string('ownerId').empty()),
      query.view === 'warning' && ((f) => f.and([warning(f), notBreached(f)])),
      query.view === 'breached' && breached,
      query.view === 'awaitingReply' && awaitingReply,
    ];
  };
  const number = query.q ? /^(?:#|NS-)?(\d{1,9})$/i.exec(query.q.trim()) : null;
  const numbered = number
    ? await matchingNumbers(database.connection(), number[1])
    : [];
  const channelFilters = async () => {
    // The tickets a chat group's threads opened, each once: worked out here, as filters have no list of values. Its name
    // goes back with the rows, for the filter's chip.
    let groupName: string | null = null;
    let groupProvider: string | null = null;
    const groupTickets = query.imGroupId
      ? await (async () => {
          const connection = database.connection();
          const group = await connection.query
            .selectFrom('messagingChats')
            .select(['platform as provider', 'connectionId', 'chatId', 'name'])
            .where('id', '=', query.imGroupId!)
            .executeTakeFirst();
          if (!group) return [];
          groupName = group.name ? str(group.name) : null;
          groupProvider = str(group.provider);
          const threads = await connection.query
            .selectFrom('messagingThreads')
            .select('subjectId')
            .distinct()
            .where('subjectType', '=', 'ticket')
            .where('platform', '=', str(group.provider))
            .where('connectionId', '=', str(group.connectionId))
            .where('chatId', '=', str(group.chatId))
            .execute();
          return threads.map((row) => str(row.subjectId));
        })()
      : undefined;
    // The tickets whose mail goes through one support mailbox, each once.
    const mailboxTickets = query.mailboxId
      ? (
          await database
            .connection()
            .query.selectFrom('supportMailThreads')
            .select('ticketId')
            .distinct()
            .where('mailboxId', '=', query.mailboxId)
            .execute()
        ).map((row) => str(row.ticketId))
      : undefined;
    return { groupName, groupProvider, groupTickets, mailboxTickets };
  };
  const { groupName, groupProvider, groupTickets, mailboxTickets } =
    await channelFilters();
  const base: (Condition | false | undefined | null | '')[] = [
    ...queueFilters(),
    ...fieldFilters(query),
    ...dateFilters(query),
    groupTickets &&
      ((f) =>
        groupTickets.length
          ? f.or(groupTickets.map((id) => f.string('id').eq(id)))
          : // A group with no ticket, or none known: nothing, as no ticket's id is empty.
            f.string('id').empty()),
    mailboxTickets &&
      ((f) =>
        mailboxTickets.length
          ? f.or(mailboxTickets.map((id) => f.string('id').eq(id)))
          : f.string('id').empty()),
    query.q &&
      ((f) =>
        f.or([
          f.string('title').includes(query.q!, { mode: 'insensitive' }),
          ...numbered.map((value) => f.number('number').eq(value)),
        ])),
  ];

  const within = (extra: readonly (Condition | undefined)[]) =>
    and([...base, ...extra]);
  // Only the total: every order's buckets split the same tickets, so one count of them all is it.
  if (query.countOnly === 'true')
    return {
      data: [],
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: await repository.count({ filter: within([]) }),
      },
    };
  const sortedBuckets = () => {
    const recent: Sort = (s) => [
      s.field('updatedAt').desc(),
      s.field('id').asc(),
    ];

    let buckets: Bucket[];
    if (query.sort === 'attention') {
      const byDue: Sort = (s) => [
        s.field('slaDueAt').asc().nullsLast(),
        s.field('createdAt').asc(),
        s.field('number').asc(),
        s.field('id').asc(),
      ];
      const oldest: Sort = (s) => [
        s.field('createdAt').asc(),
        s.field('number').asc(),
        s.field('id').asc(),
      ];
      const inOpen: Condition = (f) => f.string('status').eq('open');
      const answered: Condition = (f) => f.date('firstRespondedAt').notEmpty();
      const unanswered: Condition = (f) => f.date('firstRespondedAt').empty();
      const replyOwed: Condition = (f) =>
        f.date('nextResponseStartedAt').notEmpty();
      const noReplyOwed: Condition = (f) =>
        f.date('nextResponseStartedAt').empty();
      buckets = [
        { where: within([unfinished, breached]), sort: byDue },
        { where: within([unfinished, notBreached, warning]), sort: byDue },
        {
          where: within([inOpen, quiet, unanswered]),
          sort: oldest,
        },
        {
          where: within([inOpen, quiet, answered, replyOwed]),
          sort: oldest,
        },
        {
          where: within([inOpen, quiet, answered, noReplyOwed]),
          sort: oldest,
        },
        {
          where: within([(f) => f.string('status').eq('paused'), quiet]),
          sort: oldest,
        },
        {
          where: within([(f) => f.string('status').eq('done')]),
          sort: recent,
        },
      ];
    } else if (query.sort === 'priority' || query.sort === 'status') {
      // An enum orders by its rank, not its code: one bucket per value, latest update first within.
      const field = query.sort;
      const ranked: readonly string[] =
        field === 'priority' ? PRIORITIES : TICKET_STATES;
      // Priority's rank runs urgent to low, so `desc` (most urgent first) is the rank order itself.
      const forward = field === 'priority' ? 'desc' : 'asc';
      const order = query.order === forward ? ranked : [...ranked].reverse();
      buckets = order.map((value) => ({
        where: within([(f) => f.string(field).eq(value)]),
        sort: recent,
      }));
    } else if (query.sort === 'slaDueAt') {
      buckets = [
        {
          where: within([]),
          sort: (s) => [
            s.field('slaDueAt')[query.order]().nullsLast(),
            s.field('updatedAt').desc(),
            s.field('id').asc(),
          ],
        },
      ];
    } else {
      const field = query.sort;
      buckets = [
        {
          where: within([]),
          // Tickets created in the same moment, as an import's can be, go by their numbers, which follow the
          // order they were made in: never by id, which follows nothing a person sees.
          sort: (s) => [
            s.field(field)[query.order](),
            ...(field === 'createdAt'
              ? [s.field('number')[query.order]()]
              : []),
            s.field('id').asc(),
          ],
        },
      ];
    }

    // The ticket whose number is the one typed comes first, whatever the order: "#1" is a search for ticket 1, and the
    // tickets whose numbers only hold a 1 come after it. Until 2026-12-09 it took its place among them by the list's
    // order, and an old one fell past the first rows a quick search shows.
    const exact = number ? Number(number[1]) : null;
    if (exact !== null && numbered.includes(exact)) {
      const isExact: Condition = (f) => f.number('number').eq(exact);
      const notExact: Condition = (f) => f.number('number').ne(exact);
      buckets = [
        { where: within([isExact]), sort: recent },
        ...buckets.map((bucket) => ({
          ...bucket,
          where: and([bucket.where, notExact]),
        })),
      ];
    }

    return buckets;
  };
  // A group is named only to whoever may open a ticket it brought, whatever else narrows the list.
  const namesGroup =
    groupTickets !== undefined &&
    groupTickets.length > 0 &&
    (await repository.count({
      filter: (f) => f.or(groupTickets.map((id) => f.string('id').eq(id))),
    })) > 0;
  const buckets = sortedBuckets();
  const { rows, total } = await pageBuckets(
    repository,
    buckets,
    query.page,
    query.pageSize,
  );
  return {
    data: await ticketSummaries(database.connection(), rows, now),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      ...(query.imGroupId
        ? {
            imGroup: {
              id: query.imGroupId,
              name: namesGroup ? groupName : null,
              provider: namesGroup ? groupProvider : null,
            },
          }
        : {}),
    },
  };
}
