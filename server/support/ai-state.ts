import type { DatabaseConnection } from '@nocobase/db';
import {
  conversationOf,
  type ConversationEntry,
} from '../providers/support-agents/summary.js';
import type { NextStepKind } from '../providers/support-agents/next-step.js';
import {
  readSkill,
  type SkillLibrary,
} from '../providers/support-agents/skills.js';
import { worthSummarizing } from '../providers/support-agents/summary.js';
import { parseJson, toDate } from './ticket-rows.js';
import { APPROVAL_REQUESTS } from './agent-runs.js';
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const resultOf = (v: unknown) => parseJson<Record<string, unknown>>(v) ?? null;

/** A ticket's summary as the page should treat it. */
export async function summaryOf(
  connection: DatabaseConnection,
  ticket: Record<string, unknown>,
  on: boolean,
  /** The version of the summary skill a run would follow now: one written by another is out of date. */
  skillVersion: string,
  context?: {
    entries: readonly ConversationEntry[];
    latestEntryId: string | null;
    resolveTasks?: boolean;
    runs?: Record<string, unknown>[];
  },
) {
  const ticketId = str(ticket.id);
  const both =
    context?.runs?.filter(
      (run) =>
        run.capability === 'summary' || run.capability === 'investigation',
    ) ??
    (await connection.query
      .selectFrom('supportAgentRuns')
      .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
      .select([
        'supportAgentRuns.id as id',
        'capability',
        'status',
        'result',
        'user.name as authorizedByName',
        'sourceEntryId',
        'skillVersion',
        'finishedAt',
        'trigger',
        'authorizedById',
      ])
      .where('supportAgentRuns.ticketId', '=', ticketId)
      .where((eb) =>
        eb.or(
          ['summary', 'investigation'].map((capability) =>
            eb(
              'supportAgentRuns.id',
              'in',
              eb
                .selectFrom('supportAgentRuns as recent')
                .select('recent.id')
                .where('recent.ticketId', '=', ticketId)
                .where('recent.capability', '=', capability)
                .orderBy('recent.id', 'desc')
                .limit(10),
            ),
          ),
        ),
      )
      .orderBy('supportAgentRuns.id', 'desc')
      .execute());
  const runs = both.filter((run) => run.capability !== 'investigation');
  const entries =
    context?.entries ?? (await conversationOf(connection, ticketId));
  const latest = entries.length ? str(entries.at(-1)?.id) : '';
  const ready = runs.find((run) => run.status === 'succeeded');
  // An investigation newer than the summary stands in its place, and opening the ticket never asks for another: a
  // person asks again when it reads out of date.
  const investigated = both.find(
    (run) => run.capability === 'investigation' && run.status === 'succeeded',
  );
  if (investigated && (!ready || str(investigated.id) > str(ready.id))) {
    const result = resultOf(investigated.result);
    const shown = {
      runId: str(investigated.id),
      trigger: str(investigated.trigger) || null,
      authorizedById: str(investigated.authorizedById) || null,
      authorizedBy: investigated.authorizedById
        ? {
            id: str(investigated.authorizedById),
            name: str(investigated.authorizedByName),
          }
        : null,
      readUpTo: str(result?.noteEntryId) || null,
      stale: investigationStale(result, entries),
      text: str(result?.summary) || null,
      at: toDate(investigated.finishedAt)?.toISOString() ?? null,
    };
    if (!on) return { state: 'off' as const, ...shown };
    if (runs.some((run) => run.status === 'queued' || run.status === 'running'))
      return { state: 'pending' as const, ...shown };
    return { state: 'ready' as const, ...shown };
  }
  const text = ready ? str(resultOf(ready.result)?.text) : '';
  const shown = {
    runId: ready ? str(ready.id) : null,
    trigger: ready ? str(ready.trigger) || null : null,
    authorizedById: ready ? str(ready.authorizedById) || null : null,
    authorizedBy: ready?.authorizedById
      ? { id: str(ready.authorizedById), name: str(ready.authorizedByName) }
      : null,
    readUpTo: str(ready?.sourceEntryId) || null,
    stale: Boolean(
      ready &&
      (str(ready.sourceEntryId) !== latest ||
        str(ready.skillVersion) !== skillVersion),
    ),
    text: text || null,
    at: toDate(ready?.finishedAt)?.toISOString() ?? null,
  };
  if (!on) return { state: 'off' as const, ...shown };
  if (runs.some((run) => run.status === 'queued' || run.status === 'running'))
    return { state: 'pending' as const, ...shown };
  if (!worthSummarizing(ticket.description, entries))
    return { state: 'none' as const, ...shown };
  // Up to date with what was said and with how it is to be written: a changed skill writes it again when it is read.
  if (
    ready &&
    str(ready.sourceEntryId) === latest &&
    str(ready.skillVersion) === skillVersion
  )
    return { state: 'ready' as const, ...shown };
  // Failed on this very conversation: reopening the ticket must not spend on it again by itself.
  const newest = runs[0];
  if (newest?.status === 'failed' && str(newest.sourceEntryId) === latest)
    return { state: 'failed' as const, ...shown };
  return { state: 'needed' as const, ...shown };
}

/** Whether anything was said or settled on the ticket after an investigation's note. */
function investigationStale(
  result: Record<string, unknown> | null,
  entries: readonly ConversationEntry[],
): boolean {
  const noteId = str(result?.noteEntryId);
  return entries.some(
    (entry) =>
      isConversationEntry(entry) && str(entry.id) > noteId && noteId !== '',
  );
}

/**
 * A ticket's investigation as the page and the agents should treat it: the latest that finished, with which sources
 * it checked, and whether newer entries came after its note. Never asked for by reading it.
 */
export async function investigationOf(
  connection: DatabaseConnection,
  ticket: Record<string, unknown>,
  on: boolean,
  context?: {
    entries: readonly ConversationEntry[];
    runs?: Record<string, unknown>[];
  },
) {
  const ticketId = str(ticket.id);
  const runs =
    context?.runs?.filter((run) => run.capability === 'investigation') ??
    (await connection.query
      .selectFrom('supportAgentRuns')
      .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
      .select([
        'supportAgentRuns.id as id',
        'status',
        'result',
        'failureCode',
        'user.name as authorizedByName',
        'finishedAt',
        'trigger',
        'authorizedById',
      ])
      .where('supportAgentRuns.ticketId', '=', ticketId)
      .where('capability', '=', 'investigation')
      .orderBy('supportAgentRuns.id', 'desc')
      .limit(10)
      .execute());
  const ready = runs.find((run) => run.status === 'succeeded');
  const result = resultOf(ready?.result);
  // Read only when there is a note to be out of date.
  const entries = ready
    ? (context?.entries ?? (await conversationOf(connection, ticketId)))
    : [];
  const newest = runs[0];
  const shown = {
    runId: ready ? str(ready.id) : null,
    trigger: ready ? str(ready.trigger) || null : null,
    authorizedBy: ready?.authorizedById
      ? { id: str(ready.authorizedById), name: str(ready.authorizedByName) }
      : null,
    at: toDate(ready?.finishedAt)?.toISOString() ?? null,
    summary: str(result?.summary) || null,
    avoid: Array.isArray(result?.avoid)
      ? (result.avoid as unknown[]).map(str).filter(Boolean)
      : [],
    sources: Array.isArray(result?.sources)
      ? (result.sources as Record<string, unknown>[])
      : [],
    noteEntryId: str(result?.noteEntryId) || null,
    stale: ready ? investigationStale(result, entries) : false,
    /** The latest attempt's failure, when it is newer than what is shown. */
    failure:
      newest?.status === 'failed'
        ? {
            runId: str(newest.id),
            code: str(newest.failureCode) || 'unknown',
          }
        : null,
  };
  if (newest?.status === 'queued' || newest?.status === 'running')
    return { state: 'pending' as const, ...shown };
  if (ready) return { state: 'ready' as const, ...shown };
  if (newest?.status === 'failed')
    return { state: 'failed' as const, ...shown };
  return { state: on ? ('none' as const) : ('off' as const), ...shown };
}

/** A ticket's next step as the page should treat it, with the actions still waiting. */
export async function nextStepOf(
  connection: DatabaseConnection,
  ticket: Record<string, unknown>,
  on: boolean,
  skillVersion: string,
  context?: {
    entries: readonly ConversationEntry[];
    latestEntryId: string | null;
    resolveTasks?: boolean;
    runs?: Record<string, unknown>[];
  },
) {
  const ticketId = str(ticket.id);
  const runs =
    context?.runs?.filter((run) => run.capability === 'nextStep') ??
    (await connection.query
      .selectFrom('supportAgentRuns')
      .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
      .select([
        'supportAgentRuns.id as id',
        'status',
        'result',
        'user.name as authorizedByName',
        'sourceEntryId',
        'skillVersion',
        'finishedAt',
        'trigger',
        'authorizedById',
      ])
      .where('supportAgentRuns.ticketId', '=', ticketId)
      .where('capability', '=', 'nextStep')
      .orderBy('supportAgentRuns.id', 'desc')
      .limit(10)
      .execute());
  const ready = runs.find((run) => run.status === 'succeeded');
  const proposed = (resultOf(ready?.result)?.actions ?? []) as Record<
    string,
    unknown
  >[];
  const rows = ready
    ? await connection.query
        .selectFrom('supportAgentSuggestions')
        .select(['id', 'value', 'status'])
        .where('runId', '=', str(ready.id))
        .where('action', '=', 'nextStep')
        .orderBy('id')
        .execute()
    : [];
  const numbers = proposed
    .map((action) => Number(action.number))
    .filter((number) => Number.isInteger(number) && number > 0);
  const tasks =
    numbers.length && context?.resolveTasks !== false
      ? await connection.query
          .selectFrom('tasks')
          .select(['id', 'number'])
          .where('number', 'in', numbers)
          .execute()
      : [];
  // Written in order, one row for each action: the rows still pending are what is left to do.
  const actions = proposed.flatMap((action, index) => {
    const row = rows[index];
    if (!row || str(row.status) !== 'pending') return [];
    const task = tasks.find(
      (one) => Number(one.number) === Number(action.number),
    );
    return [
      {
        suggestionId: str(row.id),
        kind: action.kind as NextStepKind,
        reason: str(action.reason),
        ...(typeof action.text === 'string' ? { text: action.text } : {}),
        ...(typeof action.title === 'string' ? { title: action.title } : {}),
        ...(task
          ? { task: { id: str(task.id), number: Number(task.number) } }
          : {}),
        ...(typeof action.item === 'string'
          ? { item: action.item as (typeof APPROVAL_REQUESTS)[number] }
          : {}),
        ...(typeof action.amount === 'number' ? { amount: action.amount } : {}),
      },
    ];
  });
  const latestId = context
    ? (context.latestEntryId ?? '')
    : str(
        (
          await connection.query
            .selectFrom('ticketEntries')
            .select('id')
            .where('ticketId', '=', ticketId)
            .orderBy('id', 'desc')
            .executeTakeFirst()
        )?.id,
      );
  const shown = {
    runId: ready ? str(ready.id) : null,
    trigger: ready ? str(ready.trigger) || null : null,
    authorizedById: ready ? str(ready.authorizedById) || null : null,
    authorizedBy: ready?.authorizedById
      ? { id: str(ready.authorizedById), name: str(ready.authorizedByName) }
      : null,
    readUpTo: str(ready?.sourceEntryId) || null,
    stale: Boolean(
      ready &&
      (str(ready.sourceEntryId) !== latestId ||
        str(ready.skillVersion) !== skillVersion),
    ),
    at: toDate(ready?.finishedAt)?.toISOString() ?? null,
    actions,
  };
  if (!on) return { state: 'off' as const, ...shown, actions: [] };
  if (ticket.status === 'done')
    return { state: 'none' as const, ...shown, actions: [] };
  if (runs.some((run) => run.status === 'queued' || run.status === 'running'))
    return { state: 'pending' as const, ...shown };
  if (
    ready &&
    str(ready.sourceEntryId) === latestId &&
    str(ready.skillVersion) === skillVersion
  )
    return { state: 'ready' as const, ...shown };
  const newest = runs[0];
  if (newest?.status === 'failed' && str(newest.sourceEntryId) === latestId)
    return { state: 'failed' as const, ...shown };
  return { state: 'needed' as const, ...shown };
}

/** A human's value stays current. Acceptance keeps the generating run's reading position. */
export async function problemTypeOf(
  connection: DatabaseConnection,
  ticket: Record<string, unknown>,
) {
  const last = await connection.query
    .selectFrom('ticketEntries')
    .leftJoin(
      'supportAgentRuns',
      'supportAgentRuns.id',
      'ticketEntries.agentRunId',
    )
    .select([
      'ticketEntries.at',
      'ticketEntries.agentRunId',
      'supportAgentRuns.sourceEntryId',
      'supportAgentRuns.finishedAt',
    ])
    .where('ticketEntries.ticketId', '=', str(ticket.id))
    .where('ticketEntries.action', '=', 'problemTypeChanged')
    .orderBy('ticketEntries.id', 'desc')
    .executeTakeFirst();
  return {
    value: str(ticket.problemType) || null,
    at: toDate(last?.at)?.toISOString() ?? null,
    generatedAt: toDate(last?.finishedAt)?.toISOString() ?? null,
    runId: str(last?.agentRunId) || null,
    readUpTo: str(last?.sourceEntryId) || null,
    stale: false,
  };
}

/** Shared snapshot for model consumers; reads only, never refreshes or writes. Business snapshot data uses at most three reads; current skill metadata is read through the plugin. */
export async function ticketAiStateOf(
  connection: DatabaseConnection,
  ticket: Record<string, unknown>,
  entries: readonly ConversationEntry[],
  skills?: SkillLibrary,
) {
  const ticketId = str(ticket.id);
  const runs = await connection.query
    .selectFrom('supportAgentRuns')
    .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
    .leftJoin('supportAgentSkills as summaryMapping', (join) =>
      join.on('summaryMapping.slug', '=', 'ticket-summary'),
    )
    .leftJoin('supportAgentSkills as nextMapping', (join) =>
      join.on('nextMapping.slug', '=', 'next-step'),
    )
    .selectAll('supportAgentRuns')
    .select([
      'user.name as authorizedByName',
      'summaryMapping.skillId as summarySkillId',
      'nextMapping.skillId as nextSkillId',
    ])
    .where('supportAgentRuns.ticketId', '=', ticketId)
    .where((eb) =>
      eb.or(
        ['summary', 'nextStep', 'investigation'].map((capability) =>
          eb(
            'supportAgentRuns.id',
            'in',
            eb
              .selectFrom('supportAgentRuns as recent')
              .select('recent.id')
              .where('recent.ticketId', '=', ticketId)
              .where('recent.capability', '=', capability)
              .orderBy('recent.id', 'desc')
              .limit(10),
          ),
        ),
      ),
    )
    .orderBy('supportAgentRuns.id', 'desc')
    .execute();
  const [summarySkill, nextSkill] = await Promise.all([
    readSkill('ticket-summary'),
    readSkill('next-step'),
  ]);
  // Current detail reads do not enumerate version history or resolve its authors.
  const [summaryCurrent, nextCurrent] = skills
    ? await Promise.all([
        runs[0]?.summarySkillId
          ? skills.get(str(runs[0].summarySkillId)).catch(() => null)
          : null,
        runs[0]?.nextSkillId
          ? skills.get(str(runs[0].nextSkillId)).catch(() => null)
          : null,
      ])
    : [null, null];
  const version = (key: 'summarySkillId' | 'nextSkillId', fallback: string) => {
    const current = key === 'summarySkillId' ? summaryCurrent : nextCurrent;
    return current ? `v${current.version}` : fallback;
  };
  const context = {
    runs,
    entries: entries.filter(isConversationEntry),
    latestEntryId: str(entries.at(-1)?.id) || null,
    resolveTasks: false,
  };
  const [summary, nextStep, problemType, investigation] = await Promise.all([
    summaryOf(
      connection,
      ticket,
      true,
      version('summarySkillId', summarySkill.version),
      context,
    ),
    nextStepOf(
      connection,
      ticket,
      true,
      version('nextSkillId', nextSkill.version),
      context,
    ),
    problemTypeOf(connection, ticket),
    investigationOf(connection, ticket, true, context),
  ]);
  return {
    problemType,
    summary,
    // What a model needs of it: its conclusion and what not to do, with its time and freshness.
    investigation:
      investigation.state === 'ready' ||
      (investigation.state === 'pending' && investigation.runId)
        ? {
            runId: investigation.runId,
            at: investigation.at,
            stale: investigation.stale,
            summary: investigation.summary,
            avoid: investigation.avoid,
          }
        : null,
    nextStep,
  };
}

export function isConversationEntry(entry: ConversationEntry): boolean {
  return (
    ['customerMessage', 'reply', 'note'].includes(str(entry.type)) ||
    [
      'taskStatusChanged',
      'approvalSubmitted',
      'approvalApproved',
      'approvalRejected',
      'approvalWithdrawn',
    ].includes(str(entry.action))
  );
}
