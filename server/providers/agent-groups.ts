import type { DatabaseManager } from '@nocobase/db';

import type { Knex } from 'knex';
import { str } from '../support/records.js';
import { IN_GROUP } from '../support/agent-runs.js';
import { byIds, userNames } from '../support/records.js';
import { aggregateInstant, toDate } from '../support/ticket-rows.js';
import { derived } from './support-query.js';
type Root = () => ReturnType<DatabaseManager['connection']>;

// The latest of creation, a placement, its decision and a requested rewrite orders each group.
// Reduce each stream before combining it, then hydrate only the requested page.
export async function groupPage(
  root: Root,
  page: number,
  pageSize: number,
  takenOut?: 'true',
) {
  const db = root();
  const client = await db.client<Knex>();
  let eligible = db.query.selectFrom('supportAgentGroups');
  if (takenOut)
    eligible = eligible.where((eb) =>
      eb.exists(
        eb
          .selectFrom('supportAgentSuggestions')
          .select('id')
          .whereRef('value', '=', 'supportAgentGroups.id')
          .where('action', '=', 'linkTask')
          .where('status', '=', 'rejected'),
      ),
    );
  const count = await eligible
    .select((eb) => [eb.fn.countAll().as('total')])
    .executeTakeFirst();
  const total = Number(count?.total);
  const membership = db.query
    .selectFrom('supportAgentSuggestions')
    .where('action', '=', 'linkTask')
    .where('status', 'in', [...IN_GROUP, 'rejected'])
    .groupBy('value');
  const events = [
    membership.select((eb) => [
      'value as gid',
      eb.fn.max('createdAt').as('stamp'),
    ]),
    membership.select((eb) => [
      'value as gid',
      eb.fn.max('decidedAt').as('stamp'),
    ]),
    db.query
      .selectFrom('supportAgentRuns')
      .where('capability', '=', 'groupBrief')
      .groupBy('sourceEntryId')
      .select((eb) => [
        'sourceEntryId as gid',
        eb.fn.max('createdAt').as('stamp'),
      ]),
  ].map((q) =>
    client.from(derived(client, q, 'events')).select('gid', 'stamp'),
  );
  const changes = client.unionAll(events).as('changes');
  const ranked: { id: string; latest: unknown }[] = await client
    .from(derived(client, eligible.select(['id', 'createdAt as started']), 'g'))
    .leftJoin(changes, 'gid', 'g.id')
    .groupBy('g.id', 'started')
    .select(
      'g.id',
      client.raw(
        'case when max(stamp)>started then max(stamp) else started end as latest',
      ),
    )
    .orderBy('latest', 'desc')
    .orderBy('g.id', 'desc')
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const ids = ranked.map((row) => str(row.id));
  const records = await byIds(
    db,
    'supportAgentGroups',
    ['id', 'theme', 'reason', 'runId', 'createdAt'],
    ids,
  );
  const groups = ids
    .map((id) => records.get(id))
    .filter((row) => row !== undefined);
  const time = (value: unknown) => toDate(value)?.getTime() ?? 0;
  const changed = new Map(
    ranked.map((row) => [str(row.id), aggregateInstant(db, row.latest)!]),
  );
  const places = ids.length ? await membershipRows() : [];
  function membershipRows() {
    return root()
      .query.selectFrom('supportAgentSuggestions')
      .select([
        'ticketId',
        'runId',
        'value',
        'status',
        'decidedById',
        'decidedAt',
        'createdAt',
      ])
      .where('action', '=', 'linkTask')
      .where('status', 'in', [...IN_GROUP, 'rejected'])
      .where('value', 'in', ids)
      .orderBy('id')
      .execute();
  }
  // The latest look that put a ticket in each group, the one that made it where none has since: a place a look
  // wrote stands unanswered, and one a person made or took out is theirs.
  const lastRun = new Map(
    groups.map((group) => {
      const latest = places
        .filter(
          (place) => place.value === group.id && place.status === 'pending',
        )
        .sort((a, b) => time(b.createdAt) - time(a.createdAt))[0];
      return [str(group.id), str(latest?.runId ?? group.runId)] as const;
    }),
  );
  // The ticket each of those looks ran on: its process is that ticket's to open.
  const lookedFrom = new Map(
    (groups.length
      ? await root()
          .query.selectFrom('supportAgentRuns')
          .select(['id', 'ticketId'])
          .where('id', 'in', [...new Set(lastRun.values())])
          .execute()
      : []
    ).map((run) => [str(run.id), str(run.ticketId)]),
  );
  const [tickets, people, rewrites] = await Promise.all([
    byIds(
      root(),
      'tickets',
      ['id', 'number', 'title'],
      [
        ...places.map((place) => str(place.ticketId)),
        ...lookedFrom.values(),
      ].filter(Boolean),
    ),
    userNames(
      root(),
      places.map((place) => str(place.decidedById)).filter(Boolean),
    ),
    // The groups whose description is being written again, told as the ticket's own card tells it.
    groups.length
      ? root()
          .query.selectFrom('supportAgentRuns')
          .select('sourceEntryId')
          .where('capability', '=', 'groupBrief')
          .where('status', 'in', ['queued', 'running'])
          .where(
            'sourceEntryId',
            'in',
            groups.map((group) => str(group.id)),
          )
          .execute()
      : [],
  ]);
  const describing = new Set(rewrites.map((row) => str(row.sourceEntryId)));
  // Whose word put tickets in a group: a place written already answered, by them, as saying a doubted ticket
  // reports the same problem writes it. The same reading as the card's.
  const saidBy = (groupId: unknown) =>
    [
      ...new Set(
        places
          .filter(
            (place) =>
              place.value === groupId &&
              place.status !== 'rejected' &&
              place.decidedById &&
              toDate(place.decidedAt)?.getTime() ===
                toDate(place.createdAt)?.getTime(),
          )
          .map((place) => str(place.decidedById)),
      ),
    ].flatMap((id) => {
      const person = people.get(id);
      return person ? [person] : [];
    });
  const lastLook = (groupId: string) => {
    const runId = lastRun.get(groupId) ?? '';
    const ticket = tickets.get(lookedFrom.get(runId) ?? '');
    return ticket
      ? {
          runId,
          ticket: {
            id: str(ticket.id),
            number: Number(ticket.number),
            title: str(ticket.title),
          },
        }
      : null;
  };
  return {
    data: groups.map((group) => ({
      id: str(group.id),
      runId: str(group.runId),
      theme: str(group.theme),
      reason: str(group.reason),
      describing: describing.has(str(group.id)),
      confirmedBy: saidBy(group.id),
      at: toDate(group.createdAt)!.toISOString(),
      updatedAt: changed.get(str(group.id))!.toISOString(),
      lastLook: lastLook(str(group.id)),
      tickets: places
        .filter((place) => place.value === group.id)
        .flatMap((place) => {
          // A ticket deleted since is no longer anything to show.
          const ticket = tickets.get(str(place.ticketId));
          if (!ticket) return [];
          const state: 'found' | 'person' | 'out' =
            place.status === 'rejected'
              ? 'out'
              : place.status === 'accepted'
                ? 'person'
                : 'found';
          return [
            {
              id: str(ticket.id),
              number: Number(ticket.number),
              title: str(ticket.title),
              state,
              decidedBy: people.get(str(place.decidedById)) ?? null,
              decidedAt: toDate(place.decidedAt)?.toISOString() ?? null,
            },
          ];
        })
        .sort((a, b) => a.number - b.number),
    })),
    meta: { total, page, pageSize },
  };
}
