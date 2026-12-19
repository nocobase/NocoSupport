import type { DatabaseManager } from '@nocobase/db';
import type { Knex } from 'knex';
import { z } from 'zod';
import type { Citation } from '../routes/support/agent-context.js';
import {
  AGENT_ACTIONS,
  AGENT_CAPABILITIES,
  AGENT_RUN_STATUSES,
  HANDOFF_REASONS,
  HELD_REASONS,
  IN_GROUP,
  REPLY_ACTIONS,
  SUGGESTION_STATUSES,
  type SuggestionStatus,
} from '../support/agent-runs.js';
import { firstSection } from '../support/ai-state.js';
import { byIds, str, userNames } from '../support/records.js';
import { toDate } from '../support/ticket-rows.js';
import { PRIORITIES } from '../support/values.js';
import { type NextStepKind } from './support-agents/next-step.js';
import { agentRunResult } from './support-agents/service.js';
import { derived } from './support-query.js';

type Root = () => ReturnType<DatabaseManager['connection']>;
/**
 * What a run sets by itself, so that what a person takes back of it is a suggestion `rejected`: the tags and the
 * priority of triage, and a ticket's place in the group a look for the same problem put it in.
 */

const SET_BY_ITSELF = [
  'addTag',
  'setPriority',
  'linkTask',
] as const satisfies readonly (typeof AGENT_ACTIONS)[number][];

interface RunQuery {
  page: number;
  pageSize: number;
  status?: string;
  capability?: string[];
  changed?: 'true' | 'false';
  grouped?: 'true';
  doubted?: 'true';
  nothing?: 'true';
  mode?: 'suggest' | 'auto';
}
const historyFields = [
  'id',
  'ticketId',
  'result',
  'capability',
  'status',
  'authorizedById',
  'model',
  'trigger',
  'skillVersion',
  'attempts',
  'failureCode',
  'createdAt',
  'finishedAt',
];
// A result can be an object, a string encoding an object, or plain text. Validate
// the decoded string inside CASE so the optimizer cannot evaluate a partial cast
// or JSON extraction on malformed input before a separate WHERE predicate.
const postgresResult = `(case when pg_input_is_valid(payload #>> '{}', 'jsonb')
  then cast(payload #>> '{}' as jsonb) end)`;
const mysqlResult = `case when json_valid(json_unquote(payload))
  then json_unquote(payload) end`;

async function runPage(
  root: Root,
  {
    page,
    pageSize,
    status,
    capability,
    changed,
    grouped,
    doubted,
    nothing,
    mode,
  }: RunQuery,
) {
  const db = root();
  let runs = db.query.selectFrom('supportAgentRuns');
  if (status) runs = runs.where('status', '=', status);
  if (capability) runs = runs.where('capability', 'in', capability);
  if (mode) runs = runs.where('capability', '=', 'reply');
  const match = (
    actions: readonly string[],
    exclude: boolean,
    rejected = false,
  ) => {
    runs = runs.where((eb) => {
      let suggestions = eb
        .selectFrom('supportAgentSuggestions')
        .select('runId')
        .whereRef('runId', '=', 'supportAgentRuns.id')
        .where('action', 'in', [...actions]);
      if (rejected) suggestions = suggestions.where('status', '=', 'rejected');
      const exists = eb.exists(suggestions);
      return exclude ? eb.not(exists) : exists;
    });
  };
  if (changed) match(SET_BY_ITSELF, changed === 'false', true);
  if (grouped) match(['linkTask'], false);
  if (doubted) match(['maybeSame'], false);
  if (nothing) match(['linkTask', 'maybeSame'], true);
  const offset = (page - 1) * pageSize;
  if (!mode) {
    const count = await runs
      .select((eb) => [eb.fn.countAll().as('total')])
      .executeTakeFirst();
    const rows = await runs
      .select(historyFields)
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .limit(pageSize)
      .offset(offset)
      .execute();
    return { total: Number(count?.total), rows };
  }
  // Old trial replies recorded "test". Only load the JSON payload of the requested page.
  const client = await db.client<Knex>();
  const source = derived(
    client,
    runs.select(['id', 'createdAt as created', 'result as payload']),
    'replies',
  );
  // Results are JSON objects or a JSON string containing an object on older writes.
  const field =
    db.dialect === 'postgres'
      ? `${postgresResult} ->> 'mode'`
      : db.dialect === 'mysql'
        ? `binary json_unquote(json_extract(${mysqlResult}, '$.mode'))`
        : "case when json_valid(json_extract(payload,'$')) then json_extract(json_extract(payload,'$'), '$.mode') end";
  const matches = client
    .from(source)
    .whereRaw(
      mode === 'auto' ? '? = ?' : '? in (?, ?)',
      mode === 'auto'
        ? [client.raw(field), 'auto']
        : [client.raw(field), 'suggest', 'test'],
    );
  const count = (await matches.clone().count({ total: '*' }).first()) as {
    total: string | number;
  };
  const ids = await matches
    .orderBy('created', 'desc')
    .orderBy('id', 'desc')
    .limit(pageSize)
    .offset(offset)
    .pluck<string[]>('id');
  const rows = ids.length
    ? await db.query
        .selectFrom('supportAgentRuns')
        .select(historyFields)
        .where('id', 'in', ids)
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'desc')
        .execute()
    : [];
  return { total: Number(count?.total), rows };
}
export async function runHistory(root: Root, input: RunQuery) {
  const { page, pageSize } = input;
  // What a run set by itself that a person took back: its suggestions, of those actions, a person rejected.
  const takenBack = () =>
    root()
      .query.selectFrom('supportAgentSuggestions')
      .where('action', 'in', [...SET_BY_ITSELF])
      .where('status', '=', 'rejected' satisfies SuggestionStatus);
  const { total, rows } = await runPage(root, input);
  const runIds = rows.map((row) => str(row.id));
  const backRows = runIds.length
    ? await takenBack()
        .where('runId', 'in', runIds)
        .select([
          'id',
          'runId',
          'ticketId',
          'action',
          'value',
          'reason',
          'decidedById',
          'decidedAt',
        ])
        .orderBy('id', 'asc')
        .execute()
    : [];
  // What a look was not sure of, with how a person answered it.
  const doubtRows = runIds.length
    ? await root()
        .query.selectFrom('supportAgentSuggestions')
        .where('action', '=', 'maybeSame')
        .where('runId', 'in', runIds)
        .select([
          'id',
          'runId',
          'value',
          'status',
          'reason',
          'decidedById',
          'decidedAt',
        ])
        .orderBy('id', 'asc')
        .execute()
    : [];
  // What became of the replies the runs drafted or sent.
  const replyRows = runIds.length
    ? await root()
        .query.selectFrom('supportAgentSuggestions')
        .where('action', 'in', [...REPLY_ACTIONS])
        .where('runId', 'in', runIds)
        .select(['runId', 'status', 'decidedById', 'decidedAt'])
        .orderBy('id', 'asc')
        .execute()
    : [];
  const results = new Map(
    rows.map((row) => [str(row.id), agentRunResult(row.result)]),
  );
  // The groups whose description a run wrote again, by their name as it stands and the tickets standing in them.
  const describedIds = [
    ...new Set(
      rows
        .filter((row) => row.capability === 'groupBrief')
        .map((row) => str(results.get(str(row.id))?.groupId))
        .filter(Boolean),
    ),
  ];
  const [describedGroups, describedMembers] = describedIds.length
    ? await Promise.all([
        root()
          .query.selectFrom('supportAgentGroups')
          .select(['id', 'theme'])
          .where('id', 'in', describedIds)
          .execute(),
        root()
          .query.selectFrom('supportAgentSuggestions')
          .select(['value', 'ticketId'])
          .where('action', '=', 'linkTask')
          .where('status', 'in', [...IN_GROUP])
          .where('value', 'in', describedIds)
          .execute(),
      ])
    : [[], []];
  const [tickets, people, tagRows] = await Promise.all([
    byIds(
      root(),
      'tickets',
      ['id', 'number', 'title'],
      [
        ...rows.map((row) => str(row.ticketId)),
        ...describedMembers.map((row) => str(row.ticketId)),
        ...backRows
          .filter((row) => row.action === 'linkTask')
          .map((row) => str(row.ticketId)),
        ...doubtRows.map((row) => str(row.value)),
        // The tickets a look named as reporting the same problem.
        ...[...results.values()].flatMap((result) =>
          Array.isArray(result?.found) ? (result.found as unknown[]) : [],
        ),
      ],
    ),
    userNames(
      root(),
      [
        ...rows.map((row) => str(row.authorizedById)),
        ...backRows.map((row) => str(row.decidedById)),
        ...doubtRows.map((row) => str(row.decidedById)),
        ...replyRows.map((row) => str(row.decidedById)),
      ].filter(Boolean),
    ),
    byIds(
      root(),
      'tags',
      ['id', 'name', 'color'],
      [
        ...[...results.values()].flatMap(
          (result) => (result?.tagIds as string[] | undefined) ?? [],
        ),
        ...backRows
          .filter((row) => row.action === 'addTag')
          .map((row) => str(row.value)),
      ],
    ),
  ]);
  const ticketOf = (id: unknown) => {
    const ticket = tickets.get(str(id));
    return ticket
      ? {
          id: str(ticket.id),
          number: Number(ticket.number),
          title: str(ticket.title),
        }
      : null;
  };
  const doubtsOf = (id: string) =>
    doubtRows
      .filter((row) => str(row.runId) === id)
      .map((row) => ({
        id: str(row.id),
        other: ticketOf(row.value),
        status: row.status as SuggestionStatus,
        reason: str(row.reason),
        decidedBy: people.get(str(row.decidedById)) ?? null,
        decidedAt: toDate(row.decidedAt)?.toISOString() ?? null,
      }));
  // Keep the last rejection per direct send, in the same order as rejectionCounts.
  const rejected = new Map(
    replyRows
      .filter(
        (row) =>
          row.status === 'rejected' &&
          results.get(str(row.runId))?.sent === true,
      )
      .map((row) => [str(row.runId), row]),
  );
  const replyOf = (id: string) => {
    const rejection = rejected.get(id);
    const row = rejection ?? replyRows.find((one) => str(one.runId) === id);
    return row
      ? {
          status: row.status as SuggestionStatus,
          decidedBy: people.get(str(row.decidedById)) ?? null,
          decidedAt: toDate(row.decidedAt)?.toISOString() ?? null,
          cause: rejection
            ? rejection.decidedById
              ? 'flagged'
              : 'handedOver'
            : null,
        }
      : null;
  };
  const changedOf = (id: string) =>
    backRows
      .filter((row) => str(row.runId) === id)
      .map((row) => {
        const tag =
          row.action === 'addTag' ? tagRows.get(str(row.value)) : null;
        return {
          id: str(row.id),
          tag: tag
            ? {
                id: str(tag.id),
                name: str(tag.name),
                color: str(tag.color),
              }
            : null,
          priority:
            row.action === 'setPriority' &&
            (PRIORITIES as readonly string[]).includes(str(row.value))
              ? (row.value as (typeof PRIORITIES)[number])
              : null,
          ticket: row.action === 'linkTask' ? ticketOf(row.ticketId) : null,
          reason: str(row.reason),
          decidedBy: people.get(str(row.decidedById)) ?? null,
          decidedAt: toDate(row.decidedAt)?.toISOString() ?? null,
        };
      });
  /** A described group as it stands, its tickets by number; null once it is gone. */
  const describedGroupOf = (groupId: unknown) => {
    const group = describedGroups.find((one) => one.id === groupId);
    if (!group) return null;
    return {
      theme: str(group.theme),
      tickets: describedMembers
        .filter((row) => row.value === groupId)
        .flatMap((row) => {
          const ticket = ticketOf(row.ticketId);
          return ticket ? [ticket] : [];
        })
        .sort((a, b) => a.number - b.number),
    };
  };

  type Result = Record<string, unknown>;
  const groupingResult = (result: Result) => {
    return {
      groups:
        typeof result.theme === 'string' && Number(result.tickets) > 0
          ? [
              {
                theme: result.theme,
                tickets: Number(result.tickets) + 1,
              },
            ]
          : [],
      proposed: Number(result.added ?? 0),
      // The other tickets it named as reporting the problem, for a look that recorded them; one deleted
      // since is left out.
      ...(Array.isArray(result.found)
        ? {
            found: (result.found as unknown[]).flatMap((id) => {
              const ticket = ticketOf(id);
              return ticket ? [ticket] : [];
            }),
          }
        : {}),
      // What it did besides: how many tickets it was not sure of, and whether it took the ticket out of the
      // group it no longer found.
      ...(Array.isArray(
        (result.unsure as { tickets?: unknown } | undefined)?.tickets,
      )
        ? {
            doubted: (result.unsure as { tickets: unknown[] }).tickets.length,
          }
        : {}),
      ...(result.left === true ? { left: true } : {}),
    };
  };
  const textResult = (result: Result) => {
    return {
      text: result.text,
      // A colleague's reply translated: the language it was put into.
      ...(typeof result.target === 'string' ? { target: result.target } : {}),
      ...(typeof result.answerable === 'boolean'
        ? {
            answerable: result.answerable,
            citations: result.citations as z.infer<typeof Citation>[],
          }
        : {}),
      ...(result.mode
        ? {
            mode: result.mode as 'test' | 'suggest' | 'auto',
            handoff: (result.handoff ?? null) as {
              reason: (typeof HANDOFF_REASONS)[number];
              note: string;
            } | null,
            ...(typeof result.sent === 'boolean' ? { sent: result.sent } : {}),
            ...(typeof result.held === 'string'
              ? { held: result.held as (typeof HELD_REASONS)[number] }
              : {}),
          }
        : {}),
    };
  };
  const structuredResult = (result: Result) => {
    // A group's description written again: the group, what it wrote or that it kept the one there, and a new
    // name where it gave one.
    if (typeof result.groupId === 'string')
      return {
        group: describedGroupOf(result.groupId),
        ...(typeof result.text === 'string' ? { text: result.text } : {}),
        ...(result.kept === true ? { kept: true } : {}),
        ...(typeof result.theme === 'string' &&
        typeof result.themeBefore === 'string'
          ? { renamed: result.theme }
          : {}),
      };
    if (Array.isArray(result.themes))
      return {
        themes: (result.themes as Record<string, unknown>[]).map((theme) => ({
          theme: str(theme.theme),
          tickets: Number(theme.tickets),
        })),
        spikes: Number(result.spikes ?? 0),
      };
    // A next step: what it proposed, by kind.
    if (Array.isArray(result.actions))
      return {
        steps: (result.actions as Record<string, unknown>[]).map((action) => ({
          kind: action.kind as NextStepKind,
          reason: str(action.reason),
        })),
      };
    if ('added' in result) return groupingResult(result);
    if (Array.isArray(result.groups))
      return {
        groups: (result.groups as Record<string, unknown>[]).map((group) => ({
          theme: str(group.theme),
          tickets: Number(group.tickets),
        })),
        proposed: Number(result.proposed ?? 0),
      };
    return null;
  };
  const resultOf = (id: string) => {
    const result = results.get(id);
    if (!result) return null;
    const structured = structuredResult(result);
    if (structured) return structured;
    // A translation: the language found, any asked for, and the translation, none when it needed none.
    if ('language' in result)
      return {
        language: typeof result.language === 'string' ? result.language : null,
        requested:
          typeof result.requested === 'string' ? result.requested : null,
        ...(typeof result.text === 'string' ? { text: result.text } : {}),
      };
    // An investigation, or a ticket's summary: the conclusion, one or two sentences, not the note it heads. An
    // investigation keeps it as its note's first section, or, made before, as a `summary` of its own.
    if (typeof result.summary === 'string' && !('text' in result))
      return { summary: result.summary };
    if (typeof result.note === 'string')
      return { summary: firstSection(result.note) };
    if (typeof result.text === 'string') return textResult(result);
    return {
      tags: ((result.tagIds as string[] | undefined) ?? []).flatMap((tagId) => {
        // A tag deleted since is no longer anything to show.
        const tag = tagRows.get(tagId);
        return tag
          ? [{ id: tagId, name: str(tag.name), color: str(tag.color) }]
          : [];
      }),
      priority: result.priority as (typeof PRIORITIES)[number],
      reason: str(result.reason),
    };
  };
  return {
    data: rows.map((row) => {
      const id = str(row.id);
      const ticket = tickets.get(str(row.ticketId));
      return {
        id,
        capability: row.capability as (typeof AGENT_CAPABILITIES)[number],
        status: row.status as (typeof AGENT_RUN_STATUSES)[number],
        ticket: ticket
          ? {
              id: str(ticket.id),
              number: Number(ticket.number),
              title: str(ticket.title),
            }
          : null,
        authorizedBy: people.get(str(row.authorizedById)) ?? null,
        model: str(row.model) || null,
        trigger: str(row.trigger) || null,
        skillVersion: str(row.skillVersion) || null,
        attempts: Number(row.attempts),
        failureCode: str(row.failureCode) || null,
        result: resultOf(id),
        changed: changedOf(id),
        doubts: doubtsOf(id),
        reply: replyOf(id),
        createdAt: toDate(row.createdAt)!.toISOString(),
        finishedAt: toDate(row.finishedAt)?.toISOString() ?? null,
      };
    }),
    meta: { total, page, pageSize },
  };
}
export async function agentStatistics(root: Root) {
  // Every action's count at every status in one query, each pair not found counted as none.
  const counted = new Map(
    (
      await root()
        .query.selectFrom('supportAgentSuggestions')
        .select((eb) => [
          'action',
          'status',
          eb.fn.countAll<number | string>().as('count'),
        ])
        .groupBy(['action', 'status'])
        .execute()
    ).map((row) => [
      `${str(row.action)}:${str(row.status)}`,
      Number(row.count),
    ]),
  );
  const data = AGENT_ACTIONS.map((action) => ({
    action,
    ...(Object.fromEntries(
      SUGGESTION_STATUSES.map((status) => [
        status,
        counted.get(`${action}:${status}`) ?? 0,
      ]),
    ) as Record<SuggestionStatus, number>),
  }));
  // What the look for the same problem judged is each ticket it put with others: the first ticket of a group was
  // put with nothing, so a group of n tickets is n - 1 judgements, and two tickets taken apart is one of them
  // turned down rather than one of two. Nobody accepts one by a click, and none waits to be accepted: as with
  // what triage sets, a judgement holds until a person takes its ticket out, so what was found shows in the
  // figures at once.
  const countGroups = async () => {
    const places = await root()
      .query.selectFrom('supportAgentSuggestions')
      .select((eb) => [
        'value as groupId',
        'status',
        eb.fn.countAll().as('count'),
      ])
      .groupBy(['value', 'status'])
      .where('action', '=', 'linkTask')
      .where('status', 'in', [...IN_GROUP, 'rejected'])
      .execute();
    const groups = new Map<string, { standing: number; takenOut: number }>();
    for (const place of places) {
      const id = str(place.groupId);
      const group = groups.get(id) ?? { standing: 0, takenOut: 0 };
      if (place.status === 'rejected') group.takenOut += Number(place.count);
      // A place a person made, by saying a ticket the look doubted is the same problem, is no judgement of the
      // look's: it is counted where it was answered, under `maybeSame`.
      else if (place.status === 'pending')
        group.standing += Number(place.count);
      groups.set(id, group);
    }
    return groups;
  };
  const groups = await countGroups();
  const grouped = data.find((row) => row.action === 'linkTask');
  if (grouped) {
    grouped.pending = 0;
    grouped.accepted = 0;
    grouped.rejected = 0;
    for (const group of groups.values()) {
      const judged = Math.max(0, group.standing + group.takenOut - 1);
      const rejected = Math.min(group.takenOut, judged);
      grouped.rejected += rejected;
      grouped.accepted += judged - rejected;
    }
  }
  // The customer agent's replies sent directly are read apart from its drafts: what was counted against them is
  // taken out of the drafts' rejections and said by what turned it.
  const replies = data.find((row) => row.action === 'customerReply');
  if (replies) {
    const direct = await rejectionCounts(root);
    replies.rejected -= direct.flagged + direct.handedOver;
    // Drafts its words would have kept for a person are no measure of what sending sends: counted apart.
    const kept = await root()
      .query.selectFrom('supportAgentSuggestions')
      .select((eb) => ['status', eb.fn.countAll().as('count')])
      .groupBy('status')
      .where(
        'action',
        '=',
        'customerReply' satisfies (typeof AGENT_ACTIONS)[number],
      )
      .where('held', 'is not', null)
      .execute();
    let held = 0;
    for (const { status, count } of kept) {
      if (
        status === 'accepted' ||
        status === 'edited' ||
        status === 'rejected' ||
        status === 'pending'
      ) {
        replies[status] -= Number(count);
        if (status !== 'pending') held += Number(count);
      }
    }
    Object.assign(replies, { direct, held });
  }
  return data;
}
async function rejectionCounts(root: Root) {
  const db = root();
  const client = await db.client<Knex>();
  const rejected = db.query
    .selectFrom('supportAgentSuggestions as s')
    .innerJoin('supportAgentRuns as r', 'r.id', 's.runId')
    .select([
      's.id as sid',
      'r.id as rid',
      'r.result as payload',
      's.decidedById as person',
    ])
    .where('s.action', '=', 'customerReply')
    .where('s.status', '=', 'rejected');
  const sent =
    db.dialect === 'postgres'
      ? `cast(${postgresResult} -> 'sent' as text) = 'true'`
      : db.dialect === 'mysql'
        ? `json_type(json_extract(${mysqlResult},'$.sent')) = 'BOOLEAN' and json_extract(${mysqlResult},'$.sent') = true`
        : "case when json_valid(json_extract(payload,'$')) then json_type(json_extract(payload,'$'),'$.sent') end = 'true'";
  // Deduplicate before grouping by cause. A run can have both kinds of rejection.
  const ranked = client
    .from(derived(client, rejected, 'rejected'))
    .whereRaw(sent)
    .select(
      'person',
      client.raw(
        'row_number() over (partition by rid order by sid desc) as rejection_rank',
      ),
    );
  const counts: { flagged: number; total: number | string }[] = await client
    .from(ranked.as('ranked'))
    .where('rejection_rank', 1)
    .select(
      client.raw(
        "case when person is null or person = '' then 0 else 1 end as flagged",
      ),
    )
    .count({ total: '*' })
    .groupByRaw('1');
  const result = { flagged: 0, handedOver: 0 };
  for (const row of counts)
    result[row.flagged ? 'flagged' : 'handedOver'] = Number(row.total);
  return result;
}
