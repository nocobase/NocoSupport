import type { DatabaseConnection } from '@nocobase/db';
import type { Knex } from 'knex';
import { IN_GROUP } from '../support/agent-runs.js';
import { companyLogos } from '../support/files.js';
import { byIds, str, userNames } from '../support/records.js';
import {
  buildReport,
  MOST_BREACHED,
  REPORT_DIMENSIONS,
  reportSince,
  type ReportGranularity,
} from '../support/report.js';
import { tracksAny } from '../support/sla.js';
import { taskExternals, type TaskExternalView } from '../support/tasks.js';
import {
  aggregateInstant,
  parseJson,
  slaPolicyOfRow,
  toDate,
} from '../support/ticket-rows.js';
import { derived } from './support-query.js';

/** The issue a task follows, as the insights name it. */
const externalOf = (external: TaskExternalView | undefined) =>
  external
    ? { platform: external.platform, key: external.key, url: external.url }
    : null;

/** At most this many issues are listed, and this many of each one's tickets named. */
const MOST_ISSUES = 20;
const MOST_SAMPLE = 5;

/** A time zone the runtime knows, else none. */
const timeZoneOf = (value: string): string | null => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return value;
  } catch {
    return null;
  }
};

export async function supportReport(
  root: () => DatabaseConnection,
  days: number,
  granularity: ReportGranularity,
  timeZone: string,
) {
  const now = new Date();

  // Medians and local calendar buckets need individual records only within the period.
  // Older open tickets contribute just a count and the ten earliest breaches.
  const since = reportSince(now, days);
  const open = root()
    .query.selectFrom('tickets')
    .where('mergedIntoId', 'is', null)
    .where('status', '!=', 'done');
  const openCount = await open
    .select((eb) => [eb.fn.countAll().as('total')])
    .executeTakeFirstOrThrow();

  const db = root();
  const client = await db.client<Knex>();
  const overdue = open
    .select(['id', 'number as num', 'title', 'slaDueAt as due'])
    // What is overdue now, as the ticket list has it: a reply given late is over, and `slaBreached` is not yet set on
    // a ticket nobody has answered.
    .where('slaDueAt', '<=', now);
  const breached: { id: string; num: number; title: string; due: unknown }[] =
    await client
      .from(derived(client, overdue, 'overdue'))
      .select('*')
      .orderByRaw('case when due is null then 1 else 0 end')
      .orderBy('due', 'asc')
      .limit(MOST_BREACHED);
  const rows = await root()
    .query.selectFrom('tickets')
    .select([
      'id',
      'number',
      'title',
      'status',
      'priority',
      'source',
      'companyId',
      'serviceId',
      'ownerId',
      'createdAt',
      'firstRespondedAt',
      'completedAt',
      'slaPolicy',
      'slaBreached',
      'slaDueAt',
      'pausedMinutes',
    ])
    .where('mergedIntoId', 'is', null)
    .where((eb) =>
      eb.or([eb('createdAt', '>=', since), eb('completedAt', '>=', since)]),
    )
    .execute();
  // A finished ticket opened again: its status changed from finished, by the customer writing or a colleague. The
  // changes are read here, not matched with LIKE: PostgreSQL refuses LIKE on a JSON column, and writes its text
  // with spaces SQLite's has not.
  const reopens = (
    await root()
      .query.selectFrom('ticketEntries')
      .innerJoin('tickets', 'tickets.id', 'ticketEntries.ticketId')
      .select(['ticketEntries.at as at', 'ticketEntries.changes as changes'])
      .where('ticketEntries.action', '=', 'statusChanged')
      .where('ticketEntries.at', '>=', since)
      .where('tickets.mergedIntoId', 'is', null)
      .execute()
  ).flatMap((entry) =>
    parseJson<readonly { field?: unknown; from?: unknown }[]>(
      entry.changes,
    )?.some((change) => change.field === 'status' && change.from === 'done')
      ? [toDate(entry.at)!]
      : [],
  );
  // Tags are counted for the tickets that came in over the period alone.
  const tagRows = await root()
    .query.selectFrom('ticketTags')
    .innerJoin('tickets', 'tickets.id', 'ticketTags.ticketId')
    .select(['ticketTags.ticketId as ticketId', 'ticketTags.tagId as tagId'])
    .where('tickets.mergedIntoId', 'is', null)
    .where('tickets.createdAt', '>=', since)
    .execute();
  const tagsOf = new Map<string, string[]>();
  for (const row of tagRows) {
    const ticketTags = tagsOf.get(str(row.ticketId));
    if (ticketTags) ticketTags.push(str(row.tagId));
    else tagsOf.set(str(row.ticketId), [str(row.tagId)]);
  }
  const report = buildReport({
    tickets: rows.map((row) => ({
      id: str(row.id),
      number: Number(row.number),
      title: str(row.title),
      status: str(row.status),
      priority: str(row.priority) || null,
      source: str(row.source) || null,
      companyId: str(row.companyId) || null,
      serviceId: str(row.serviceId) || null,
      ownerId: str(row.ownerId) || null,
      createdAt: toDate(row.createdAt)!,
      firstRespondedAt: toDate(row.firstRespondedAt),
      completedAt: toDate(row.completedAt),
      slaPolicy: tracksAny(slaPolicyOfRow(row)),
      slaBreached: Boolean(row.slaBreached),
      slaDueAt: toDate(row.slaDueAt),
      pausedMinutes: Number(row.pausedMinutes ?? 0),
      tagIds: tagsOf.get(str(row.id)) ?? [],
    })),
    now,
    days: days,
    granularity,
    timeZone: timeZoneOf(timeZone) ?? 'UTC',
    reopens,
  });
  // Each company, tag and owner by its name; a channel and a priority are named by the page, in its language.
  const { breakdowns } = report;
  const [companies, services, tagNames, people] = await Promise.all([
    byIds(
      root(),
      'companies',
      ['id', 'name', 'shortName', 'logoFileId'],
      breakdowns.company.map((one) => one.key),
    ),
    byIds(
      root(),
      'services',
      ['id', 'name'],
      breakdowns.service.map((one) => one.key),
    ),
    byIds(
      root(),
      'tags',
      ['id', 'name'],
      breakdowns.tag.map((one) => one.key),
    ),
    userNames(
      root(),
      breakdowns.owner.map((one) => one.key),
    ),
  ]);
  const logos = await companyLogos(root(), [...companies.values()]);
  const labelled = Object.fromEntries(
    REPORT_DIMENSIONS.map((dimension) => [
      dimension,
      breakdowns[dimension].map((one) => ({
        ...one,
        label:
          dimension === 'company'
            ? str(companies.get(one.key)?.name)
            : dimension === 'service'
              ? str(services.get(one.key)?.name)
              : dimension === 'tag'
                ? str(tagNames.get(one.key)?.name)
                : dimension === 'owner'
                  ? str(people.get(one.key)?.name)
                  : one.key,
        ...(dimension === 'company' && companies.has(one.key)
          ? {
              shortName: str(companies.get(one.key)?.shortName) || null,
              logo: logos.get(one.key) ?? null,
            }
          : {}),
      })),
    ]),
  );

  return {
    ...report,
    open: Number(openCount.total),
    breached: breached.map((row) => ({
      id: str(row.id),
      number: Number(row.num),
      title: str(row.title),
      dueAt: aggregateInstant(db, row.due)?.toISOString() ?? null,
    })),
    breakdowns: labelled,
  };
}

type Kind = 'group' | 'task';
interface Figures {
  owner: string;
  recent: number | string;
  unfinished: number | string;
  tickets: number | string;
  companies: number | string;
}
interface Sample {
  owner: string;
  id: string;
  num: number;
  title: string;
}

// Deduplicate links before counting. Rank tasks and groups separately so a task still
// precedes a group with the same figures. No winner can be below 20 in its own list.
async function rankedIssues(db: DatabaseConnection, kind: Kind, since: Date) {
  const client = await db.client<Knex>();
  const links =
    kind === 'task'
      ? db.query
          .selectFrom('ticketTaskLinks')
          .innerJoin('tasks', 'tasks.id', 'ticketTaskLinks.taskId')
          .select([
            'ticketTaskLinks.taskId as owner',
            'ticketTaskLinks.ticketId as tid',
          ])
      : db.query
          .selectFrom('supportAgentSuggestions as s')
          .innerJoin('supportAgentGroups as g', 'g.id', 's.value')
          .where('s.action', '=', 'linkTask')
          .where('s.status', 'in', [...IN_GROUP])
          .select(['s.value as owner', 's.ticketId as tid']);
  const members = derived(client, links.distinct(), 'members');
  const tickets = db.query
    .selectFrom('tickets')
    .where('mergedIntoId', 'is', null);
  const recent = derived(
    client,
    tickets.select('id as currentid').where('createdAt', '>=', since),
    'recenttickets',
  );
  const all = derived(
    client,
    tickets.select(['id', 'companyId as company', 'status']),
    'alltickets',
  );
  const figures: Figures[] = await client
    .from(members)
    .join(all, 'tid', 'id')
    .leftJoin(recent, 'currentid', 'tid')
    .select(
      'owner',
      client.raw(
        "sum(case when status = 'done' then 0 else 1 end) as unfinished",
      ),
    )
    .count({ tickets: 'tid', recent: 'currentid' })
    .countDistinct({ companies: 'company' })
    .groupBy('owner')
    .havingRaw('count(tid)>1 and count(currentid)>0')
    .orderBy('recent', 'desc')
    .orderBy('unfinished', 'desc')
    .orderBy('tickets', 'desc')
    .limit(MOST_ISSUES);
  if (!figures.length) return [];
  const ids = figures.map((row) => row.owner);
  const detail = derived(
    client,
    tickets.select(['id', 'number as num', 'title', 'createdAt as created']),
    'detail',
  );
  const ranked = client
    .from(members)
    .join(detail, 'tid', 'id')
    .whereIn('owner', ids)
    .select(
      'owner',
      'id',
      'num',
      'title',
      client.raw(
        'row_number() over (partition by owner order by created desc) as position_in_group',
      ),
    );
  const samples: Sample[] = await client
    .from(ranked.as('samples'))
    .where('position_in_group', '<=', MOST_SAMPLE)
    .orderBy('position_in_group');
  const records =
    kind === 'task'
      ? await byIds(
          db,
          'tasks',
          ['id', 'title', 'number', 'status', 'source'],
          ids,
        )
      : await byIds(db, 'supportAgentGroups', ['id', 'theme'], ids);
  return figures.flatMap((row) => {
    const record = records.get(row.owner);
    if (!record) return [];
    return [
      {
        kind,
        id: row.owner,
        title: str(kind === 'task' ? record.title : record.theme),
        number: kind === 'task' ? Number(record.number) : null,
        status: str(record.status) || null,
        externalTask: record.source === 'external',
        recent: Number(row.recent),
        open: Number(row.unfinished),
        tickets: Number(row.tickets),
        companies: Number(row.companies),
        sample: samples
          .filter((s) => s.owner === row.owner)
          .map((s) => ({ id: s.id, number: Number(s.num), title: s.title })),
      },
    ];
  });
}
export async function topIssues(db: DatabaseConnection, since: Date) {
  const issues = (
    await Promise.all([
      rankedIssues(db, 'task', since),
      rankedIssues(db, 'group', since),
    ])
  )
    .flat()
    .sort(
      (a, b) => b.recent - a.recent || b.open - a.open || b.tickets - a.tickets,
    )
    .slice(0, MOST_ISSUES);

  const externals = await taskExternals(
    db,
    issues.filter((issue) => issue.externalTask).map((issue) => issue.id),
  );
  return issues.map(({ externalTask, ...issue }) => ({
    ...issue,
    external: externalTask ? externalOf(externals.get(issue.id)) : null,
  }));
}
