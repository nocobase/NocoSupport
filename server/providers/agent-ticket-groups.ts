import type {
  DatabaseConnection,
  DatabaseManager,
  RepositoryPolicy,
} from '@nocobase/db';
import type { Knex } from 'knex';
import { IN_GROUP } from '../support/agent-runs.js';
import { groupingConfidence } from '../support/ai-values.js';
import { companyLogos } from '../support/files.js';
import { byIds, str, userNames } from '../support/records.js';
import { toDate } from '../support/ticket-rows.js';
import { substatusesById } from '../support/tickets.js';
import { derived } from './support-query.js';

type Access = () => Promise<{
  policy: RepositoryPolicy | undefined;
  all: boolean;
}>;

function rowState(
  row: Record<string, unknown>,
  companies: ReadonlyMap<string, Record<string, unknown>>,
  substatuses: Awaited<ReturnType<typeof substatusesById>>,
) {
  return {
    companyShortName: str(companies.get(str(row.companyId))?.shortName) || null,
    status: str(row.status) as 'open' | 'paused' | 'done',
    substatus: substatuses.get(str(row.substatusId)) ?? null,
    updatedAt: toDate(row.updatedAt)?.toISOString() ?? '',
  };
}

/**
 * How many of a group's other tickets are answered for a ticket's page, which lists the first few and unfolds the rest;
 * more than that are only counted.
 */
const MOST_GROUP_TICKETS = 50;
export function ticketGroups(
  root: () => ReturnType<DatabaseManager['connection']>,
) {
  /**
   * The problems a ticket shares with other tickets: for each group it stands in, the other tickets in it and the
   * tasks they are linked to. Those the viewer may see are named, so they can open one and judge whether it is one
   * problem; the rest are only counted. Which task covers the problem is never judged here: a task is shown because a
   * ticket of the group is linked to it, which is a fact, and linking this ticket to it is its owner's call.
   */
  const groupsOf = async (access: Access, ticket: Record<string, unknown>) => {
    const ticketId = str(ticket.id);
    const places = await root()
      .query.selectFrom('supportAgentSuggestions')
      .innerJoin(
        'supportAgentGroups',
        'supportAgentGroups.id',
        'supportAgentSuggestions.value',
      )
      .leftJoin(
        'supportAgentRuns',
        'supportAgentRuns.id',
        'supportAgentGroups.runId',
      )
      .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
      .select([
        'supportAgentRuns.trigger as trigger',
        'supportAgentRuns.authorizedById as authorizedById',
        'user.name as authorizedByName',
        'supportAgentSuggestions.id as suggestionId',
        'supportAgentSuggestions.status as status',
        'supportAgentGroups.id as groupId',
        'supportAgentGroups.runId as runId',
        'supportAgentGroups.theme as theme',
        'supportAgentGroups.reason as reason',
        'supportAgentGroups.confidence as confidence',
        'supportAgentGroups.createdAt as createdAt',
      ])
      .where('supportAgentSuggestions.ticketId', '=', ticketId)
      .where('supportAgentSuggestions.action', '=', 'linkTask')
      .where('supportAgentSuggestions.status', 'in', [...IN_GROUP])
      .orderBy('supportAgentSuggestions.id')
      .execute();
    if (!places.length) return [];
    const { policy, all } = await access();
    const groupIds = places.map((row) => str(row.groupId));
    const { counts, othersOf, seen } = await groupTickets(
      root(),
      policy,
      all,
      ticketId,
      groupIds,
    );
    const members = await root()
      .query.selectFrom('supportAgentSuggestions')
      .select(['value', 'decidedById', 'decidedAt', 'createdAt'])
      .where('decidedById', 'is not', null)
      .where('action', '=', 'linkTask')
      .where('status', 'in', [...IN_GROUP])
      .where(
        'value',
        'in',
        places.map((row) => str(row.groupId)),
      )
      .execute();
    // Whose word put tickets in a group, where it was a person's: a place written already answered, by them, as
    // saying a doubted ticket reports the same problem writes it. The card says so, beside or in place of what the
    // tickets share.
    const saidBy = (groupId: unknown): string[] => [
      ...new Set(
        members
          .filter(
            (member) =>
              member.value === groupId &&
              member.decidedById &&
              toDate(member.decidedAt)?.getTime() ===
                toDate(member.createdAt)?.getTime(),
          )
          .map((member) => str(member.decidedById)),
      ),
    ];
    const confirmers = await userNames(
      root(),
      places.flatMap((row) => saidBy(row.groupId)),
    );
    // The groups whose description is being written again: what they said before spoke of other tickets, so the
    // card says one is on its way in its place.
    const describing = new Set(
      (
        await root()
          .query.selectFrom('supportAgentRuns')
          .select('sourceEntryId')
          .where('capability', '=', 'groupBrief')
          .where('status', 'in', ['queued', 'running'])
          .where(
            'sourceEntryId',
            'in',
            places.map((row) => str(row.groupId)),
          )
          .execute()
      ).map((row) => str(row.sourceEntryId)),
    );
    const visible = new Map(seen.map((one) => [str(one.id), one]));
    const [companies, links] = await Promise.all([
      byIds(
        root(),
        'companies',
        ['id', 'name', 'shortName', 'logoFileId'],
        [...seen.map((one) => one.companyId), ticket.companyId].filter(Boolean),
      ),
      // What each of them, and this ticket, is linked to: the tasks are shown as those tickets have them.
      root()
        .query.selectFrom('ticketTaskLinks')
        .innerJoin('tasks', 'tasks.id', 'ticketTaskLinks.taskId')
        .select([
          'ticketTaskLinks.ticketId as ticketId',
          'tasks.id as id',
          'tasks.number as number',
          'tasks.title as title',
          'tasks.status as status',
          'tasks.source as source',
        ])
        .where('ticketTaskLinks.ticketId', 'in', [...visible.keys(), ticketId])
        .orderBy('tasks.number')
        .execute(),
    ]);
    const [logos, substatuses] = await Promise.all([
      companyLogos(root(), [...companies.values()]),
      substatusesById(root(), [
        ...seen.map((one) => one.substatusId),
        ticket.substatusId,
      ]),
    ]);
    const taskOf = (row: (typeof links)[number]) => ({
      id: str(row.id),
      number: Number(row.number),
      title: str(row.title),
      done: row.status === 'done',
      external: row.source === 'external',
    });
    const tasksOf = (id: string) =>
      links.filter((row) => row.ticketId === id).map(taskOf);
    // A group every other ticket has left says nothing: one ticket alone shares a problem with nobody.
    const standing = places.filter(
      (row) => (counts.get(str(row.groupId)) ?? 0) > 0,
    );
    return standing.map((row) => {
      const others = othersOf(row.groupId);
      const named = [...others]
        .flatMap((id) => {
          const one = visible.get(id);
          return one ? [one] : [];
        })
        .sort((a, b) => Number(a.number) - Number(b.number));
      // What the group is called and why speak of every ticket in it: given only to someone who may open them all.
      const whole = others.every((id) => visible.has(id));
      return {
        suggestionId: str(row.suggestionId),
        runId: str(row.runId),
        trigger: str(row.trigger) || null,
        authorizedBy: row.authorizedById
          ? { id: str(row.authorizedById), name: str(row.authorizedByName) }
          : null,
        theme: whole ? str(row.theme) : '',
        reason: whole ? str(row.reason) : '',
        describing: describing.has(str(row.groupId)),
        confirmedBy: saidBy(row.groupId).flatMap((personId) => {
          const person = confirmers.get(personId);
          return person ? [person] : [];
        }),
        confidence: groupingConfidence(row.confidence),
        at: toDate(row.createdAt)?.toISOString() ?? null,
        others: counts.get(str(row.groupId)),
        own: {
          id: ticketId,
          number: Number(ticket.number),
          title: str(ticket.title),
          company: str(companies.get(str(ticket.companyId))?.name) || null,
          companyId: str(ticket.companyId) || null,
          companyLogo: logos.get(str(ticket.companyId)) ?? null,
          ...rowState(ticket, companies, substatuses),
          done: ticket.status === 'done',
          tasks: tasksOf(ticketId),
        },
        tickets: named.slice(0, MOST_GROUP_TICKETS).map((one) => ({
          id: str(one.id),
          number: Number(one.number),
          title: str(one.title),
          company: str(companies.get(str(one.companyId))?.name) || null,
          companyId: str(one.companyId) || null,
          companyLogo: logos.get(str(one.companyId)) ?? null,
          ...rowState(one, companies, substatuses),
          sameCompany:
            Boolean(one.companyId) && one.companyId === ticket.companyId,
          done: one.status === 'done',
          tasks: tasksOf(str(one.id)),
        })),
      };
    });
  };

  /**
   * The tickets the last look was not sure report the same problem as this one, those this person may open: a
   * ticket's existence is no more theirs to learn here than anywhere, and the reason speaks of them all, so it is
   * given only to someone who may see them all. One standing in this ticket's group by now is no longer in doubt.
   */
  const maybeSameOf = async (
    access: Access,
    ticket: Record<string, unknown>,
  ) => {
    const ticketId = str(ticket.id);
    const rows = await root()
      .query.selectFrom('supportAgentSuggestions')
      .select(['id', 'runId', 'value', 'reason'])
      .where('ticketId', '=', ticketId)
      .where('action', '=', 'maybeSame')
      .where('status', '=', 'pending')
      .orderBy('id')
      .execute();
    if (!rows.length) return null;
    const places = await root()
      .query.selectFrom('supportAgentSuggestions')
      .select(['ticketId', 'value'])
      .where('action', '=', 'linkTask')
      .where('status', 'in', [...IN_GROUP])
      .where('ticketId', 'in', [ticketId, ...rows.map((row) => str(row.value))])
      .execute();
    const groupOf = new Map(
      places.map((row) => [str(row.ticketId), str(row.value)]),
    );
    const own = groupOf.get(ticketId);
    const doubted = rows.filter(
      (row) => !(own && groupOf.get(str(row.value)) === own),
    );
    if (!doubted.length) return null;
    const { policy } = await access();
    if (!policy) return null;
    const seen = (
      (await root()
        .repository('tickets')
        .withPolicy(policy)
        .findMany({
          filter: (f) =>
            f.or(doubted.map((row) => f.string('id').eq(str(row.value)))),
        })) as readonly Record<string, unknown>[]
    ).filter((one) => !one.mergedIntoId);
    if (!seen.length) return null;
    const visible = new Map(seen.map((one) => [str(one.id), one]));
    const companies = await byIds(
      root(),
      'companies',
      ['id', 'name', 'shortName', 'logoFileId'],
      seen.map((one) => one.companyId).filter(Boolean),
    );
    const [logos, substatuses] = await Promise.all([
      companyLogos(root(), [...companies.values()]),
      substatusesById(
        root(),
        seen.map((one) => one.substatusId),
      ),
    ]);
    const shown = doubted.flatMap((row) => {
      const one = visible.get(str(row.value));
      return one ? [{ row, one }] : [];
    });
    return {
      runId: str(shown[0].row.runId),
      reason:
        shown.length === doubted.length
          ? str(shown[0].row.reason) || null
          : null,
      tickets: shown
        .map(({ row, one }) => ({
          suggestionId: str(row.id),
          id: str(one.id),
          number: Number(one.number),
          title: str(one.title),
          company: str(companies.get(str(one.companyId))?.name) || null,
          companyId: str(one.companyId) || null,
          companyLogo: logos.get(str(one.companyId)) ?? null,
          ...rowState(one, companies, substatuses),
          sameCompany:
            Boolean(one.companyId) && one.companyId === ticket.companyId,
          done: one.status === 'done',
        }))
        .sort((a, b) => a.number - b.number),
    };
  };

  return { groupsOf, maybeSameOf };
}

// Count every distinct placement, but hydrate only the 50 names shown by each card.
// A restricted reader may only see late matches, so apply the cap after the policy there.
async function groupTickets(
  db: DatabaseConnection,
  policy: RepositoryPolicy | undefined,
  all: boolean,
  ticketId: string,
  groups: string[],
) {
  const client = await db.client<Knex>();
  const pairs = db.query
    .selectFrom('supportAgentSuggestions as s')
    .leftJoin('tickets as t', 't.id', 's.ticketId')
    .select(['s.value as gid', 's.ticketId as tid', 't.number as num'])
    .where('s.action', '=', 'linkTask')
    .where('s.status', 'in', [...IN_GROUP])
    .where('s.value', 'in', groups)
    .where('s.ticketId', '!=', ticketId)
    .distinct();
  const ranked = client
    .from(derived(client, pairs, 'pairs'))
    .select(
      'gid',
      'tid',
      client.raw('count(*) over (partition by gid) as total'),
      client.raw(
        'row_number() over (partition by gid order by case when num is null then 1 else 0 end, num) as position_in_group',
      ),
    );
  const query = client.from(ranked.as('ranked')).select('gid', 'tid', 'total');
  if (all) query.where('position_in_group', '<=', MOST_GROUP_TICKETS);
  const members: { gid: string; tid: string; total: number | string }[] =
    await query;
  const counts = new Map(members.map((row) => [row.gid, Number(row.total)]));
  const othersOf = (groupId: unknown) =>
    members.filter((row) => row.gid === groupId).map((row) => row.tid);
  const ids = [...new Set(members.map((row) => row.tid))];
  const seen: Record<string, unknown>[] = [];
  // Repository filters expand to one OR per id. Stay below the SQLite expression depth.
  if (policy) {
    const tickets = db.repository('tickets').withPolicy(policy);
    for (let i = 0; i < ids.length; i += 500) {
      const batch = ids.slice(i, i + 500);
      seen.push(
        ...(await tickets.findMany({
          filter: (f) => f.or(batch.map((id) => f.string('id').eq(id))),
        })),
      );
    }
  }
  return { counts, othersOf, seen };
}
