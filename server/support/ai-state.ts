import type { DatabaseConnection } from '@nocobase/db';
import {
  conversationOf,
  type ConversationEntry,
  laterThan,
} from '../providers/support-agents/summary.js';
import type { NextStepKind } from '../providers/support-agents/next-step.js';
import {
  readSkill,
  type SkillLibrary,
} from '../providers/support-agents/skills.js';
import {
  isReopened,
  worthSummarizing,
} from '../providers/support-agents/summary.js';
import { parseJson, toDate } from './ticket-rows.js';
import { APPROVAL_REQUESTS } from './agent-runs.js';
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const resultOf = (v: unknown) => parseJson<Record<string, unknown>>(v) ?? null;

/**
 * What writes a ticket's summary: the next step's run, which says where the ticket stands in the same answer. An
 * investigation writes none: its conclusion is its note's first section, which the next step reads.
 */
const SUMMARY_SOURCES = ['nextStep', 'summary'];

/** The summary a run wrote: a next step's, or, from before they were one answer, a summary run's own. */
const summaryTextOf = (run: Record<string, unknown>): string => {
  const result = resultOf(run.result);
  return run.capability === 'summary'
    ? str(result?.text)
    : str(result?.summary);
};

/**
 * A ticket's summary as the page should treat it. It has no run of its own: the next step's run writes it, so what is
 * read here is the latest next step that says where the ticket stands, or a summary run kept from before the two were
 * one answer, which reads out of date since the skill that wrote it is no longer the one in use.
 */
export async function summaryOf(
  connection: DatabaseConnection,
  ticket: Record<string, unknown>,
  on: boolean,
  /** The version of the `ticket-brief` skill a run would follow now: a summary written by another is out of date. */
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
    context?.runs?.filter((run) =>
      SUMMARY_SOURCES.includes(str(run.capability)),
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
          SUMMARY_SOURCES.map((capability) =>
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
  const entries =
    context?.entries ?? (await conversationOf(connection, ticketId));
  // Anything added to the timeline after what a run read, of whatever kind: a message, a reply, a note, an agent's
  // note or what the system recorded. A run reads up to the newest entry of the whole timeline.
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
  const saidSince = (run: Record<string, unknown> | undefined) =>
    latestId !== '' && latestId !== str(run?.sourceEntryId);
  const ready = runs.find(
    (run) => run.status === 'succeeded' && summaryTextOf(run),
  );
  const pending = runs.some(
    (run) => run.status === 'queued' || run.status === 'running',
  );
  const stale = Boolean(
    ready && (saidSince(ready) || str(ready.skillVersion) !== skillVersion),
  );
  const shown = {
    runId: ready ? str(ready.id) : null,
    trigger: ready ? str(ready.trigger) || null : null,
    authorizedById: ready ? str(ready.authorizedById) || null : null,
    authorizedBy: ready?.authorizedById
      ? { id: str(ready.authorizedById), name: str(ready.authorizedByName) }
      : null,
    readUpTo: str(ready?.sourceEntryId) || null,
    stale,
    text: ready ? summaryTextOf(ready) : null,
    at: toDate(ready?.finishedAt)?.toISOString() ?? null,
  };
  if (!on) return { state: 'off' as const, ...shown };
  if (pending) return { state: 'pending' as const, ...shown };
  // Up to date with what was said and with how it is to be written: a changed skill writes it again when it is read.
  if (ready && !stale) return { state: 'ready' as const, ...shown };
  // A finished ticket that says it faster than a summary would is left without one; an unfinished one gets its
  // summary with its next step, whatever its length.
  if (
    ticket.status === 'done' &&
    !worthSummarizing(ticket.description, entries)
  )
    return { state: 'none' as const, ...shown };
  // Failed on this very conversation: reopening the ticket must not spend on it again by itself.
  const newest = runs[0];
  if (newest?.status === 'failed' && !saidSince(newest))
    return { state: 'failed' as const, ...shown };
  return { state: 'needed' as const, ...shown };
}

/**
 * What a note's first section says, without its heading and as plain words: an investigation's conclusion, read in a
 * list's cell, where a link's Markdown would show as it is written. A link keeps its words; the run's process has it.
 */
export function firstSection(note: string): string {
  const lines = note.trim().split('\n');
  const start = lines[0]?.startsWith('#') ? 1 : 0;
  const end = lines.findIndex(
    (line, at) => at >= start && line.startsWith('#'),
  );
  return lines
    .slice(start, end < 0 ? undefined : end)
    .join(' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1')
    .replace(/\*\*|`/gu, '')
    .trim();
}

/** Whether anything was said or settled on the ticket after an investigation's note. */
function investigationStale(
  result: Record<string, unknown> | null,
  entries: readonly ConversationEntry[],
): boolean {
  const noteId = str(result?.noteEntryId);
  if (noteId === '') return false;
  // Its note is among what is read, with its time; one that is not (deleted, or older than all of it) goes by its id.
  const note = entries.find((entry) => str(entry.id) === noteId) ?? {
    id: noteId,
    type: 'note',
    content: null,
  };
  return entries.some(
    (entry) => isConversationEntry(entry) && laterThan(entry, note),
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
    avoid: Array.isArray(result?.avoid)
      ? (result.avoid as unknown[]).map(str).filter(Boolean)
      : [],
    sources: Array.isArray(result?.sources)
      ? (result.sources as Record<string, unknown>[])
      : [],
    noteEntryId: str(result?.noteEntryId) || null,
    stale: ready ? investigationStale(result, entries) : false,
    /**
     * While the newest is queued and not yet taken up: a new ticket's waits for its triage and its look for the same
     * problem (`afterOthers`), one asked for again only for the next pass (`queued`).
     */
    waiting:
      newest?.status === 'queued'
        ? newest.trigger === 'ticketCreated'
          ? ('afterOthers' as const)
          : ('queued' as const)
        : null,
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
  // In one read: the actions the run proposed, and any grouping waiting on the ticket's owner, which the run reads too.
  const written = ready
    ? await connection.query
        .selectFrom('supportAgentSuggestions')
        .select(['id', 'value', 'status', 'action', 'createdAt'])
        .where('ticketId', '=', ticketId)
        .where((eb) =>
          eb.or([
            eb.and([
              eb('runId', '=', str(ready.id)),
              eb('action', '=', 'nextStep'),
            ]),
            eb.and([
              eb('action', '=', 'linkTask'),
              eb('status', '=', 'pending'),
            ]),
          ]),
        )
        .orderBy('id')
        .execute()
    : [];
  const rows = written.filter((row) => row.action === 'nextStep');
  // Found to be the same problem as other customers' after the next step was written: what it proposes, a task of the
  // ticket's own perhaps, no longer holds.
  const finished = toDate(ready?.finishedAt)?.getTime() ?? 0;
  const groupedSince = written.some(
    (row) =>
      row.action === 'linkTask' &&
      (toDate(row.createdAt)?.getTime() ?? 0) > finished,
  );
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
        str(ready.skillVersion) !== skillVersion ||
        groupedSince),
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
    str(ready.skillVersion) === skillVersion &&
    !groupedSince
  )
    return { state: 'ready' as const, ...shown };
  const newest = runs[0];
  if (newest?.status === 'failed' && str(newest.sourceEntryId) === latestId)
    return { state: 'failed' as const, ...shown };
  return { state: 'needed' as const, ...shown };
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
    .leftJoin('supportAgentSkills as nextMapping', (join) =>
      join.on('nextMapping.slug', '=', 'ticket-brief'),
    )
    .selectAll('supportAgentRuns')
    .select([
      'user.name as authorizedByName',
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
  // One skill writes both where the ticket stands and what to do next.
  const nextSkill = await readSkill('ticket-brief');
  // Current detail reads do not enumerate version history or resolve its authors.
  const nextCurrent =
    skills && runs[0]?.nextSkillId
      ? await skills.get(str(runs[0].nextSkillId)).catch(() => null)
      : null;
  const skillVersion = nextCurrent
    ? `v${nextCurrent.version}`
    : nextSkill.version;
  const context = {
    runs,
    entries: entries.filter(isConversationEntry),
    // The newest written, which a run records as what it read up to: the conversation is in timeline order, and an
    // entry written for an earlier moment is not the last of it.
    latestEntryId:
      entries.reduce<string>(
        (newest, entry) => (str(entry.id) > newest ? str(entry.id) : newest),
        '',
      ) || null,
    resolveTasks: false,
  };
  const [summary, nextStep, investigation] = await Promise.all([
    summaryOf(connection, ticket, true, skillVersion, context),
    nextStepOf(connection, ticket, true, skillVersion, context),
    investigationOf(connection, ticket, true, context),
  ]);
  return {
    summary,
    // What a model needs of it: what not to do, with its time and freshness.
    investigation:
      investigation.state === 'ready' ||
      (investigation.state === 'pending' && investigation.runId)
        ? {
            runId: investigation.runId,
            at: investigation.at,
            stale: investigation.stale,
            avoid: investigation.avoid,
          }
        : null,
    nextStep,
  };
}

export function isConversationEntry(entry: ConversationEntry): boolean {
  return (
    str(entry.action) === 'merged' ||
    isReopened(entry) ||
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
