import type { DatabaseManager } from '@nocobase/db';
import { type Context } from 'hono';
import { groupingConfidence } from '../support/ai-values.js';

import type { SupportEnv } from '../routes/support/shared.js';
import { str } from '../support/records.js';
import { ticketPolicy } from '../routes/support/ticket-access.js';
import { IN_GROUP } from '../support/agent-runs.js';
import { companyLogos } from '../support/files.js';
import { byIds, userNames } from '../support/records.js';
import { toDate } from '../support/ticket-rows.js';
import { substatusesById } from '../support/tickets.js';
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
  const groupsOf = async (
    c: Context<SupportEnv>,
    ticket: Record<string, unknown>,
  ) => {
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
    const members = await root()
      .query.selectFrom('supportAgentSuggestions')
      .select(['value', 'ticketId', 'decidedById', 'decidedAt', 'createdAt'])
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
    const othersOf = (groupId: unknown) => {
      const others = new Set(
        members
          .filter((member) => member.value === groupId)
          .map((member) => str(member.ticketId)),
      );
      others.delete(ticketId);
      return others;
    };
    // Only what this person may open is named: a ticket's existence is no more theirs to learn here than anywhere.
    const otherIds = [
      ...new Set(places.flatMap((row) => [...othersOf(row.groupId)])),
    ];
    const policy = otherIds.length
      ? await ticketPolicy(c.get('authz'), 'view')
      : null;
    const seen = policy
      ? ((await root()
          .repository('tickets')
          .withPolicy(policy)
          .findMany({
            filter: (f) => f.or(otherIds.map((id) => f.string('id').eq(id))),
          })) as readonly Record<string, unknown>[])
      : [];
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
    const standing = places.filter((row) => othersOf(row.groupId).size > 0);
    return standing.map((row) => {
      const others = othersOf(row.groupId);
      const named = [...others]
        .flatMap((id) => {
          const one = visible.get(id);
          return one ? [one] : [];
        })
        .sort((a, b) => Number(a.number) - Number(b.number));
      return {
        suggestionId: str(row.suggestionId),
        runId: str(row.runId),
        trigger: str(row.trigger) || null,
        authorizedBy: row.authorizedById
          ? { id: str(row.authorizedById), name: str(row.authorizedByName) }
          : null,
        theme: str(row.theme),
        reason: str(row.reason),
        describing: describing.has(str(row.groupId)),
        confirmedBy: saidBy(row.groupId).flatMap((personId) => {
          const person = confirmers.get(personId);
          return person ? [person] : [];
        }),
        confidence: groupingConfidence(row.confidence),
        at: toDate(row.createdAt)?.toISOString() ?? null,
        others: others.size,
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
    c: Context<SupportEnv>,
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
    const policy = await ticketPolicy(c.get('authz'), 'view');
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
