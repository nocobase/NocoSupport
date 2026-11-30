// Giving an agent work on a ticket, and what it proposes. A run is written in the transaction of the change that caused
// it, so it exists exactly when the change does, and it records whose word started it: an agent never starts on its own
// authority. Nothing an agent proposes changes a ticket until a person accepts it, through the ticket's ordinary update.

import type { DatabaseConnection } from '@nocobase/db';

import {
  inboxRuntime,
  noticeSafely,
  recordNotices,
  ticketLabel,
} from './inbox.js';
import type { AgentTrigger, GroupingConfidence } from './ai-values.js';
import { readSetting } from './settings.js';
import { parseJson, sortableId, toDate } from './ticket-rows.js';
import { lowerPriority, priorityChosenOnEntry } from './values.js';

export const AGENT_CAPABILITIES = [
  'triage',
  'summary',
  'draft',
  'reply',
  'grouping',
  // A group's description written again after its tickets changed (`queueGroupBrief`).
  'groupBrief',
  'review',
  'insight',
  'nextStep',
  'translate',
  'translateReply',
  'translateAck',
  'investigation',
  // Where a knowledge gap belongs and what to write, asked for on the Knowledge gaps page (`adviseGap`).
  'gapAdvice',
] as const;
export type AgentCapability = (typeof AGENT_CAPABILITIES)[number];

export const AGENT_RUN_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'skipped',
] as const;
export type AgentRunStatus = (typeof AGENT_RUN_STATUSES)[number];

/** What a person can accept or reject. The boundary's vocabulary, and how acceptance is counted. */
export const AGENT_ACTIONS = [
  'addTag',
  'setPriority',
  // After triage's two, which it follows on every new ticket: the acceptance figures list them in this order.
  'linkTask',
  // Beside it: what the same look was not sure of, which a person says is the same problem or is not.
  'maybeSame',
  'draftReply',
  'customerReply',
  // Retired: the automatic reply no longer prepares an approval request. Kept so the rows it wrote still read.
  'requestApproval',
  'nextStep',
] as const;
/** Requests a customer may make that only a business approval grants, by the approval item's key. */
export const APPROVAL_REQUESTS = [
  'refund',
  'discount',
  'extendService',
  'outOfScope',
] as const;
/** Drafts of a reply, which a person decides by sending them, changed or not, from the composer. */
export const REPLY_ACTIONS = [
  'draftReply',
  'customerReply',
] as const satisfies readonly AgentAction[];
export type AgentAction = (typeof AGENT_ACTIONS)[number];

export const SUGGESTION_STATUSES = [
  'pending',
  'accepted',
  'edited',
  'rejected',
  'expired',
  // What the agent carried out itself: a reply the customer agent sent, or a tag or priority triage set. A reply
  // stands until a person marks it wrong or the customer asks for a person; a tag or priority until a person takes it
  // back. Either makes it `rejected`.
  'sent',
] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';

async function insertRun(
  connection: DatabaseConnection,
  values: {
    readonly capability: AgentCapability;
    /** Null for a run over many tickets. */
    readonly ticketId: string | null;
    readonly settingVersion: number;
    readonly authorizedById: string | null;
    readonly sourceEntryId?: string | null;
    /** For a translation, the language asked for; null for the team's. */
    readonly targetLanguage?: string | null;
    readonly trigger: AgentTrigger;
    readonly now: Date;
    /** When it may first be taken up, for a run that should follow another queued at the same moment. */
    readonly notBefore?: Date;
  },
): Promise<void> {
  // A ticket merged into another is worked on there: nothing an agent does is asked of it any more.
  if (
    values.ticketId &&
    (
      await connection.query
        .selectFrom('tickets')
        .select('mergedIntoId')
        .where('id', '=', values.ticketId)
        .executeTakeFirst()
    )?.mergedIntoId
  )
    return;
  await connection.query
    .insertInto('supportAgentRuns')
    .values({
      id: sortableId(),
      capability: values.capability,
      trigger: values.trigger,
      ticketId: values.ticketId,
      status: 'queued' satisfies AgentRunStatus,
      settingVersion: values.settingVersion,
      authorizedById: values.authorizedById,
      sourceEntryId: values.sourceEntryId ?? null,
      targetLanguage: values.targetLanguage ?? null,
      attempts: 0,
      nextAttemptAt: values.notBefore ?? values.now,
      createdAt: values.now,
    })
    .execute();
}

/** Runs `work` so that nothing in it can fail the write around it: support must keep working without the agents. */
async function contained(
  connection: DatabaseConnection,
  ticketId: string,
  work: (savepoint: DatabaseConnection) => Promise<void>,
): Promise<void> {
  try {
    await connection.transaction(work);
  } catch (error) {
    inboxRuntime.current?.warn('An agent step failed on a ticket.', {
      ticketId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

type AgentSettingRecord = Awaited<ReturnType<typeof readSetting<'agent'>>>;

async function queueTriage(
  connection: DatabaseConnection,
  ticketId: string,
  now: Date,
  trigger: AgentTrigger = 'ticketCreated',
  read?: AgentSettingRecord,
): Promise<void> {
  const setting = read ?? (await readSetting(connection, 'agent'));
  if (!setting.values.enabled || setting.values.triage === 'off') return;
  await insertRun(connection, {
    capability: 'triage',
    trigger,
    ticketId,
    settingVersion: setting.version,
    authorizedById: setting.updatedById,
    now,
  });
}

/** Reasons a customer agent hands a ticket to a person rather than drafting; `requestedHuman` it never overrides. */
export const HANDOFF_REASONS = [
  'requestedHuman',
  'frustrated',
  'sensitive',
  'outOfScope',
  'repeated',
  'noKnowledge',
  // Retired: a refund, a discount or a longer service is `sensitive` now. Kept so the handovers written before read.
  'approval',
] as const;
/** The reasons a model may give: every one but the retired `approval`. */
export const MODEL_HANDOFF_REASONS = [
  'requestedHuman',
  'frustrated',
  'sensitive',
  'outOfScope',
  'repeated',
  'noKnowledge',
] as const satisfies readonly (typeof HANDOFF_REASONS)[number][];

/**
 * Whether a person has answered the customer in their own words. A reply a colleague sent from the customer agent's
 * draft, as written or changed, is still the customer agent's work (decided 2026-11-30): on trial every reply goes out
 * that way, and counting it would end the trial after a ticket's first reply while sending goes on answering.
 */
export async function answeredByAPerson(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<boolean> {
  const replied = await connection.query
    .selectFrom('ticketEntries')
    .leftJoin(
      'supportAgentRuns',
      'supportAgentRuns.id',
      'ticketEntries.agentRunId',
    )
    .select('ticketEntries.id')
    .where('ticketEntries.ticketId', '=', ticketId)
    .where('ticketEntries.type', '=', 'reply')
    .where('ticketEntries.actorType', '=', 'person')
    .where((eb) =>
      eb.or([
        eb('supportAgentRuns.capability', 'is', null),
        eb('supportAgentRuns.capability', '!=', 'reply'),
      ]),
    )
    .limit(1)
    .executeTakeFirst();
  return Boolean(replied);
}

/**
 * Whether a person has taken the ticket's conversation up: a colleague has replied to the customer on it in their own
 * words, or the customer last asked for a person. From then on what the customer is told is a person's to send, so a
 * customer's next message asks nothing of the agents; whoever handles it asks for a draft when they want one. Any
 * other handover does not (decided 2026-11-30): it was this message the sources could not answer, and the customer's
 * next may be one they do.
 */
export async function takenUpByAPerson(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<boolean> {
  if (await answeredByAPerson(connection, ticketId)) return true;
  const last = await lastReplyRun(connection, ticketId);
  return last?.handoff?.reason === 'requestedHuman';
}

/**
 * The customer agent's latest finished reply run on a ticket, but `except`: its handover, if it made one. A run from
 * when a reply could be only recorded (`mode: 'test'`) reached nobody, so its handover is none.
 */
async function lastReplyRun(
  connection: DatabaseConnection,
  ticketId: string,
  except?: string,
): Promise<{ readonly handoff: { readonly reason?: unknown } | null } | null> {
  let query = connection.query
    .selectFrom('supportAgentRuns')
    .select('result')
    .where('ticketId', '=', ticketId)
    .where('capability', '=', 'reply' satisfies AgentCapability)
    .where('status', '=', 'succeeded' satisfies AgentRunStatus);
  if (except) query = query.where('id', '!=', except);
  const last = await query.orderBy('id', 'desc').limit(1).executeTakeFirst();
  if (!last) return null;
  const result = parseJson<{ handoff?: unknown; mode?: unknown }>(last.result);
  const handoff =
    result?.handoff &&
    typeof result.handoff === 'object' &&
    result.mode !== 'test'
      ? (result.handoff as { reason?: unknown })
      : null;
  return { handoff };
}

/**
 * Queues what a customer's message asks of the agents, once: a customer writing twice in a row gets one, read after
 * both. It is the customer agent's reply (`reply`), and only before a person has taken the conversation up.
 */
async function queueCustomerReply(
  connection: DatabaseConnection,
  ticketId: string,
  now: Date,
  trigger: AgentTrigger = 'customerMessage',
  read?: AgentSettingRecord,
): Promise<void> {
  const setting = read ?? (await readSetting(connection, 'agent'));
  if (!setting.values.enabled || setting.values.customerAgent === 'off') return;
  // Once a person has it, what the customer is told is theirs: nothing is prepared unasked. They ask for a draft.
  if (
    trigger === 'customerMessage' &&
    (await takenUpByAPerson(connection, ticketId))
  )
    return;
  const waiting = await connection.query
    .selectFrom('supportAgentRuns')
    .select('id')
    .where('ticketId', '=', ticketId)
    .where('capability', '=', 'reply')
    .where('status', '=', 'queued' satisfies AgentRunStatus)
    .limit(1)
    .execute();
  if (waiting.length) return;
  await insertRun(connection, {
    capability: 'reply',
    trigger,
    ticketId,
    settingVersion: setting.version,
    authorizedById: setting.updatedById,
    now,
  });
}

/**
 * Queues the work a new ticket owes the agents, if they are on: triage, its look for the same problem and its
 * investigation, and, when it came from a customer rather than from a colleague entering it, a reply. A colleague who
 * enters a ticket from a call or a chat needs what the investigation reads as much as one a customer sent. Its
 * translation is not among them: a colleague asks for that (`queueTranslation`).
 */
export async function queueTicketAgentRuns(
  connection: DatabaseConnection,
  ticketId: string,
  now: Date,
  source = 'manual',
): Promise<void> {
  await contained(connection, ticketId, async (savepoint) => {
    // Read once for all of them: a new ticket pays one settings read whatever the agents owe it.
    const setting = await readSetting(savepoint, 'agent');
    await queueTriage(savepoint, ticketId, now, 'ticketCreated', setting);
    await queueSimilar(savepoint, ticketId, now, { read: setting });
    await queueInvestigation(savepoint, ticketId, now, setting);
    if (source !== 'manual')
      await queueCustomerReply(
        savepoint,
        ticketId,
        now,
        'ticketCreated',
        setting,
      );
  });
}

/**
 * How long after a ticket comes in its investigation may start, so one pass takes its triage and its look for the
 * same problem up first. The service also holds it back while either is queued or running (`awaitsEarlier`).
 */
const INVESTIGATION_AFTER_SIMILAR_MS = 2000;

/**
 * Queues the look into a new ticket, whoever sent or entered it, while investigation is on and a model is chosen: one
 * queued row, in the ticket's own transaction. It runs on the word of whoever turned it on, and reads only what they may. It
 * follows the ticket's triage and its look for the same problem, whose tags and group it reads.
 */
async function queueInvestigation(
  connection: DatabaseConnection,
  ticketId: string,
  now: Date,
  setting: AgentSettingRecord,
): Promise<void> {
  const { enabled, investigation, model } = setting.values;
  if (!enabled || investigation !== 'on' || !model) return;
  await insertRun(connection, {
    capability: 'investigation',
    trigger: 'ticketCreated',
    ticketId,
    settingVersion: setting.version,
    authorizedById: setting.updatedById,
    now,
    notBefore: new Date(now.getTime() + INVESTIGATION_AFTER_SIMILAR_MS),
  });
}

/**
 * Queues an investigation of a ticket at a colleague's asking, on their word and under their grants: for a ticket
 * whose customer said more since the first, or one that came in before investigation was on. Never two at once for a
 * ticket. Answers whether one was queued; false too while investigation is off or no model is chosen.
 */
export async function queueInvestigationAgain(
  connection: DatabaseConnection,
  ticketId: string,
  now: Date,
  personId: string,
): Promise<boolean> {
  const setting = await readSetting(connection, 'agent');
  const { enabled, investigation, model } = setting.values;
  if (!enabled || investigation !== 'on' || !model) return false;
  const waiting = await connection.query
    .selectFrom('supportAgentRuns')
    .select('id')
    .where('capability', '=', 'investigation' satisfies AgentCapability)
    .where('ticketId', '=', ticketId)
    .where('status', 'in', ['queued', 'running'] satisfies AgentRunStatus[])
    .executeTakeFirst();
  if (waiting) return false;
  await insertRun(connection, {
    capability: 'investigation',
    trigger: 'person',
    ticketId,
    settingVersion: setting.version,
    authorizedById: personId,
    now,
  });
  return true;
}

/**
 * Queues the translation of what a customer wrote, a ticket's opening (`entryId` null) or one of their messages, at a
 * colleague's asking: nothing is translated by itself, since most of what comes in needs none and each costs a model
 * call. Whether it needs translating is the run's to find, as the language is. Asking again (one that failed or reads
 * poorly) queues it as the first did, unless one is already on its way; into the team's working language unless the
 * colleague chose another. False when translating is off.
 */
export async function queueTranslation(
  connection: DatabaseConnection,
  ticketId: string,
  entryId: string | null,
  now: Date,
  personId: string,
  /** The language to translate into, when a colleague chose one other than the team's. */
  targetLanguage: string | null = null,
): Promise<boolean> {
  const setting = await readSetting(connection, 'agent');
  if (!setting.values.enabled || setting.values.translate === 'off')
    return false;
  let waiting = connection.query
    .selectFrom('supportAgentRuns')
    .select('id')
    .where('ticketId', '=', ticketId)
    .where('capability', '=', 'translate')
    .where('status', 'in', ['queued', 'running'] satisfies AgentRunStatus[]);
  waiting = entryId
    ? waiting.where('sourceEntryId', '=', entryId)
    : waiting.where('sourceEntryId', 'is', null);
  if ((await waiting.limit(1).execute()).length) return true;
  await insertRun(connection, {
    capability: 'translate',
    trigger: 'person',
    ticketId,
    settingVersion: setting.version,
    authorizedById: personId,
    sourceEntryId: entryId,
    targetLanguage:
      targetLanguage && targetLanguage !== setting.values.workingLanguage
        ? targetLanguage
        : null,
    now,
  });
  return true;
}

/**
 * The customer wrote again: what was prepared for them was prepared without it, so it no longer stands. Triage is
 * not asked again: it set the ticket's tags and priority as the ticket came in, and people keep them from there.
 */
export async function reconsiderAfterCustomerMessage(
  connection: DatabaseConnection,
  ticketId: string,
  now: Date,
): Promise<void> {
  await contained(connection, ticketId, async (savepoint) => {
    // A reply prepared before this message answers the wrong thing.
    await savepoint.query
      .updateTable('supportAgentSuggestions')
      .set({ status: 'expired' satisfies SuggestionStatus, decidedAt: now })
      .where('ticketId', '=', ticketId)
      .where('status', '=', 'pending')
      .where('action', '=', 'customerReply' satisfies AgentAction)
      .execute();
    // So does a draft prepared on an earlier message, once a person has taken the ticket up.
    await setAsidePreparedDrafts(savepoint, ticketId, ['customerMessage'], now);
    await queueCustomerReply(savepoint, ticketId, now);
  });
}

/**
 * Records a next step's actions as suggestions, in order, so taking or dismissing each is counted; what the last one
 * proposed and nobody decided gives way to it.
 */
export async function writeNextSteps(
  connection: DatabaseConnection,
  run: { readonly id: string; readonly ticketId: string },
  actions: readonly { readonly kind: string; readonly reason: string }[],
  now: Date,
): Promise<void> {
  await connection.query
    .updateTable('supportAgentSuggestions')
    .set({ status: 'expired' satisfies SuggestionStatus, decidedAt: now })
    .where('ticketId', '=', run.ticketId)
    .where('status', '=', 'pending')
    .where('action', '=', 'nextStep' satisfies AgentAction)
    .execute();
  for (const action of actions)
    await connection.query
      .insertInto('supportAgentSuggestions')
      .values({
        id: sortableId(),
        runId: run.id,
        ticketId: run.ticketId,
        action: 'nextStep' satisfies AgentAction,
        value: action.kind,
        reason: action.reason,
        status: 'pending' satisfies SuggestionStatus,
        createdAt: now,
      })
      .execute();
}

/** What a triage proposes for a ticket's fields. */
export interface TriageProposal {
  readonly action: 'addTag' | 'setPriority';
  readonly value: string;
}

/**
 * What a triage's result would set on its ticket, leaving out what the ticket already has, what a person has turned
 * down on this ticket (a value the agent set and they took back), a priority a person has already set, by hand since or
 * by raising it on entering the ticket, and a priority below the one the customer's own word on its impact gave it:
 * with an impact, triage only raises.
 * Null when the result is itself overtaken: the customer has written since it read the ticket.
 */
export async function triageProposals(
  connection: DatabaseConnection,
  run: {
    readonly ticketId: string;
    readonly sourceEntryId?: string | null;
  },
  result: {
    readonly tagIds: readonly string[];
    readonly priority: string;
  },
): Promise<TriageProposal[] | null> {
  const { ticketId } = run;
  const ticket = await connection.query
    .selectFrom('tickets')
    .select(['priority', 'impact', 'source'])
    .select((eb) => [
      eb
        .selectFrom('ticketEntries')
        .select('id')
        .where('ticketId', '=', ticketId)
        .where('type', '=', 'customerMessage')
        .orderBy('id', 'desc')
        .limit(1)
        .as('latestCustomerEntryId'),
    ])
    .where('id', '=', ticketId)
    .executeTakeFirst();
  if (!ticket) return null;
  if (
    'sourceEntryId' in run &&
    str(run.sourceEntryId) !== str(ticket.latestCustomerEntryId)
  )
    return null;
  const [tags, rejected, setByHand] = await Promise.all([
    connection.query
      .selectFrom('ticketTags')
      .select('tagId')
      .where('ticketId', '=', ticketId)
      .execute(),
    connection.query
      .selectFrom('supportAgentSuggestions')
      .select(['action', 'value'])
      .where('ticketId', '=', ticketId)
      .where('status', '=', 'rejected' satisfies SuggestionStatus)
      .execute(),
    connection.query
      .selectFrom('ticketEntries')
      .select('id')
      .where('ticketId', '=', ticketId)
      .where('action', '=', 'priorityChanged')
      .where('actorType', '=', 'person')
      .limit(1)
      .execute(),
  ]);
  const has = new Set(tags.map((tag) => str(tag.tagId)));
  const refused = (action: AgentAction, value: string) =>
    rejected.some((row) => row.action === action && row.value === value);
  return [
    ...result.tagIds
      .filter((id) => !has.has(id) && !refused('addTag', id))
      .map((value) => ({ action: 'addTag' as const, value })),
    ...(result.priority !== ticket.priority &&
    !setByHand.length &&
    !priorityChosenOnEntry(ticket) &&
    // The customer said how far it reaches: what that gave the ticket is not argued down.
    !(ticket.impact && lowerPriority(result.priority, str(ticket.priority))) &&
    !refused('setPriority', result.priority)
      ? [{ action: 'setPriority' as const, value: result.priority }]
      : []),
  ];
}

/** Records what a triage set on its ticket, each as the agent's own doing (`sent`), decided when it was done. */
export async function recordTriageProposals(
  connection: DatabaseConnection,
  run: { readonly id: string; readonly ticketId: string },
  proposals: readonly TriageProposal[],
  reason: string,
  now: Date,
): Promise<void> {
  for (const { action, value } of proposals)
    await connection.query
      .insertInto('supportAgentSuggestions')
      .values({
        id: sortableId(),
        runId: run.id,
        ticketId: run.ticketId,
        action,
        value,
        reason,
        status: 'sent' satisfies SuggestionStatus,
        decidedAt: now,
        createdAt: now,
      })
      .execute();
}

/**
 * A person taking back what triage set on a ticket, a tag off or the priority moved away, turns that down: it counts
 * against the agent in the acceptance figures, and triage does not set it again (`triageProposals`).
 */
export async function settleTriageTakenBack(
  connection: DatabaseConnection,
  ticketId: string,
  update: {
    /** Tags the update takes off the ticket, and the priority it moves away from. */
    readonly removedTagIds?: readonly string[];
    readonly priorityBefore?: string;
  },
  actorId: string,
  now: Date,
): Promise<void> {
  const undone = [
    ...(update.removedTagIds ?? []).map((value) => ({
      action: 'addTag' as const,
      value,
    })),
    ...(update.priorityBefore !== undefined
      ? [{ action: 'setPriority' as const, value: update.priorityBefore }]
      : []),
  ];
  for (const { action, value } of undone)
    await connection.query
      .updateTable('supportAgentSuggestions')
      .set({
        status: 'rejected' satisfies SuggestionStatus,
        decidedById: actorId,
        decidedAt: now,
      })
      .where('ticketId', '=', ticketId)
      .where('status', '=', 'sent' satisfies SuggestionStatus)
      .where('action', '=', action)
      .where('value', '=', value)
      .execute();
}

/** A gap's question as it is compared: the same words, whatever their case, spacing or closing punctuation. */
function gapKey(question: string): string {
  return question
    .trim()
    .toLowerCase()
    .replace(/\s+/gu, ' ')
    .replace(/[\s?？.。!！]+$/u, '');
}

/**
 * The questions of a ticket's gaps still open, oldest first: what a draft or an automatic reply is shown, so that one
 * that meets the same question again writes it as it was noted (`noteGap`).
 */
export async function openGapQuestions(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<string[]> {
  const rows = await connection.query
    .selectFrom('supportKnowledgeGaps')
    .select('question')
    .where('ticketId', '=', ticketId)
    .where('status', '=', 'open')
    .orderBy('id', 'asc')
    .execute();
  return rows.map((row) => String(row.question));
}

/**
 * Notes what the knowledge base could not answer on a ticket, once: a question already open on the ticket is the same
 * gap, brought up to the run that met it last, rather than another beside it. One filled before is noted afresh, as
 * the knowledge base still did not answer it.
 */
async function noteGap(
  connection: DatabaseConnection,
  run: { readonly id: string; readonly ticketId: string },
  question: string,
  now: Date,
): Promise<void> {
  const open = await connection.query
    .selectFrom('supportKnowledgeGaps')
    .select(['id', 'question'])
    .where('ticketId', '=', run.ticketId)
    .where('status', '=', 'open')
    .orderBy('id', 'asc')
    .execute();
  const same = open.find(
    (row) => gapKey(String(row.question)) === gapKey(question),
  );
  if (same) {
    await connection.query
      .updateTable('supportKnowledgeGaps')
      .set({ runId: run.id, question })
      .where('id', '=', String(same.id))
      .execute();
    return;
  }
  await connection.query
    .insertInto('supportKnowledgeGaps')
    .values({
      id: sortableId(),
      ticketId: run.ticketId,
      runId: run.id,
      question,
      status: 'open',
      createdAt: now,
    })
    .execute();
}

/** Records a finished draft as waiting for the person who asked, and what it could not answer as a gap to fill. */
export async function writeDraftOutcome(
  connection: DatabaseConnection,
  run: { readonly id: string; readonly ticketId: string },
  result: { readonly answerable: boolean; readonly gap: string | null },
  now: Date,
): Promise<void> {
  await connection.query
    .insertInto('supportAgentSuggestions')
    .values({
      id: sortableId(),
      runId: run.id,
      ticketId: run.ticketId,
      action: 'draftReply' satisfies AgentAction,
      value: run.id,
      reason: '',
      status: 'pending' satisfies SuggestionStatus,
      createdAt: now,
    })
    .execute();
  if (!result.answerable && result.gap)
    await noteGap(connection, run, result.gap, now);
}

/**
 * Whether a reply went out in a draft's words: the same lines, whatever blank lines and trailing spaces lie between
 * them. A draft put in the reply box comes back from the editor with a blank line before a list or a code block, which
 * no one wrote, so a draft sent untouched from the box reads the same as one sent from its card.
 */
export function sameDraftWords(draft: string, sent: string): boolean {
  const lines = (text: string) =>
    text
      .split('\n')
      .map((line) => line.trimEnd())
      .filter((line) => line.trim() !== '')
      .join('\n');
  return lines(draft) === lines(sent);
}

/**
 * A reply went out with a draft in it: whether it went as written or was changed is what says how far a draft can be
 * trusted. Answers the run for the timeline, or null when this is no draft of this ticket still waiting.
 */
export async function settleDraftOnReply(
  connection: DatabaseConnection,
  ticketId: string,
  runId: string,
  content: string,
  actorId: string,
  now: Date,
): Promise<string | null> {
  const run = await connection.query
    .selectFrom('supportAgentRuns')
    .select('result')
    .where('id', '=', runId)
    .where('ticketId', '=', ticketId)
    .where('capability', 'in', ['draft', 'reply'])
    .executeTakeFirst();
  if (!run) return null;
  const draft = parseJson<{ text?: unknown }>(run.result);
  const { updatedCount } = await connection.query
    .updateTable('supportAgentSuggestions')
    .set({
      status: (sameDraftWords(str(draft?.text), content)
        ? 'accepted'
        : 'edited') satisfies SuggestionStatus,
      decidedById: actorId,
      decidedAt: now,
    })
    .where('runId', '=', runId)
    .where('action', 'in', [...REPLY_ACTIONS])
    .where('status', '=', 'pending')
    .execute();
  return updatedCount ? runId : null;
}

/**
 * Records what a customer agent prepared and did not send: a draft waits in the reply box, and a handover tells the
 * owner why a person should take it.
 */
export async function writeCustomerReplyOutcome(
  connection: DatabaseConnection,
  run: { readonly id: string; readonly ticketId: string },
  result: {
    readonly text: string;
    readonly gap: string | null;
    readonly answerable: boolean;
    readonly handoff: { readonly reason: string; readonly note: string } | null;
  },
  now: Date,
): Promise<void> {
  // What the help center should have answered is noted whether it drafted or handed over: a handover because the
  // knowledge base does not say is where a gap is most often found, and it was lost while only a draft noted one.
  if (!result.answerable && result.gap)
    await noteGap(connection, run, result.gap, now);
  if (result.handoff) {
    // What it sent last did not settle it: that counts against sending.
    await connection.query
      .updateTable('supportAgentSuggestions')
      .set({ status: 'rejected' satisfies SuggestionStatus, decidedAt: now })
      .where('ticketId', '=', run.ticketId)
      .where('action', '=', 'customerReply' satisfies AgentAction)
      .where('status', '=', 'sent' satisfies SuggestionStatus)
      .execute();
    const ticket = await connection.query
      .selectFrom('tickets')
      .select(['number', 'title', 'ownerId'])
      .where('id', '=', run.ticketId)
      .executeTakeFirst();
    // Nobody owns it yet: it waits in the queue, where the ticket's page says the same.
    if (!ticket?.ownerId) return;
    // Handed over the time before too: the owner was told then, and the customer writing on is no news to them.
    if ((await lastReplyRun(connection, run.ticketId, run.id))?.handoff) return;
    const label = ticketLabel(ticket.number);
    await noticeSafely(connection, 'agentHandoff', (savepoint) =>
      recordNotices(savepoint, [
        {
          key: `agentHandoff:${run.id}`,
          userId: str(ticket.ownerId),
          type: 'agentHandoff',
          subject: { type: 'ticket', id: run.ticketId, label },
          data: {
            ticket: {
              id: run.ticketId,
              number: Number(ticket.number),
              title: str(ticket.title),
            },
            reason: result.handoff!.reason,
          },
          targetPath: `/my-tickets/${run.ticketId}`,
          params: { label, title: str(ticket.title) },
        },
      ]),
    );
    return;
  }
  if (result.text)
    await connection.query
      .insertInto('supportAgentSuggestions')
      .values({
        id: sortableId(),
        runId: run.id,
        ticketId: run.ticketId,
        action: 'customerReply' satisfies AgentAction,
        value: run.id,
        reason: '',
        status: 'pending' satisfies SuggestionStatus,
        createdAt: now,
      })
      .execute();
}

/** How far the customer agent's drafts are trusted: the bar it must meet to send, and the latest figures against it. */
export interface CustomerTrust {
  readonly sample: number;
  readonly unchangedPercent: number;
  /** Of the latest `sample` drafts decided, by a person or by the customer asking for one. */
  readonly decided: number;
  /** How many of those went out as drafted. */
  readonly unchanged: number;
  readonly met: boolean;
}

/**
 * Reads the latest decided customer replies against the bar. A reply sent and left alone does not count for it, since
 * nobody judged it; one marked wrong, or followed by a handover, counts against it. So sending can only lower the figures,
 * and drafting for a person again is what raises them.
 */
export async function customerTrustOf(
  connection: DatabaseConnection,
  bar: { readonly sample: number; readonly unchangedPercent: number },
): Promise<CustomerTrust> {
  const rows = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select('status')
    .where('action', '=', 'customerReply' satisfies AgentAction)
    .where('status', 'in', ['accepted', 'edited', 'rejected'])
    // Only what would have gone out by itself: drafts its words kept for a person, before such replies were handed
    // over, are judged by nobody's sending.
    .where('held', 'is', null)
    .orderBy('decidedAt', 'desc')
    .orderBy('id', 'desc')
    .limit(bar.sample)
    .execute();
  const unchanged = rows.filter((row) => row.status === 'accepted').length;
  return {
    sample: bar.sample,
    unchangedPercent: bar.unchangedPercent,
    decided: rows.length,
    unchanged,
    met:
      rows.length >= bar.sample &&
      unchanged * 100 >= bar.unchangedPercent * rows.length,
  };
}

/** Why a reply the agent could have sent waited for a person instead. */
export const HELD_REASONS = [
  'trust',
  'personReplied',
  'notGrounded',
  'askedBefore',
] as const;
export type HeldReason = (typeof HELD_REASONS)[number];

/**
 * The reasons a reply's own words give, the same on trial as when sending: a reply held by one is handed over in both.
 * Drafts from before that, which a trial left for a person, carry the reason in their suggestion's `held`.
 */
export const CONTENT_HELD_REASONS = ['notGrounded', 'askedBefore'] as const;
export type ContentHeldReason = (typeof CONTENT_HELD_REASONS)[number];

/**
 * The one rule of what the customer agent may send by itself, by its words alone, read alike on trial and when it
 * sends: an answer every fact of which a source backs, a courtesy, or a reply that only asks the customer for what the
 * team needs, once on a ticket. Null where it may go; otherwise why not. Whether the figures meet the bar and whether a
 * person has answered are the sending's own checks, not the reply's.
 */
export function heldByItsWords(
  result: {
    readonly text: string;
    readonly answerable: boolean;
    readonly citations: readonly unknown[];
    readonly courtesy?: boolean;
    readonly asks?: boolean;
    readonly handoff: unknown;
  },
  askedBefore: boolean,
): ContentHeldReason | null {
  if (result.handoff || !result.text || result.courtesy) return null;
  if (result.asks) return askedBefore ? 'askedBefore' : null;
  return result.answerable && result.citations.length ? null : 'notGrounded';
}

/**
 * The triggers of a draft nobody asked for: a task done for the ticket, an approval on it decided, or the customer
 * writing on a ticket a person has taken up. None of them queues a draft any more (a draft is asked for by a person),
 * but runs queued before that, and the drafts they left waiting, are still told apart by them.
 */
export const PREPARED_DRAFT_TRIGGERS = [
  'taskCompleted',
  'approvalDecided',
  'customerMessage',
] as const;

/**
 * Sets aside the drafts prepared unasked for a ticket, by what started them, that still wait in the reply box: read
 * with their runs, then marked.
 */
async function setAsidePreparedDrafts(
  connection: DatabaseConnection,
  ticketId: string,
  triggers: readonly (typeof PREPARED_DRAFT_TRIGGERS)[number][],
  now: Date,
): Promise<void> {
  const waiting = await connection.query
    .selectFrom('supportAgentSuggestions')
    .innerJoin(
      'supportAgentRuns',
      'supportAgentRuns.id',
      'supportAgentSuggestions.runId',
    )
    .select('supportAgentSuggestions.id as id')
    .where('supportAgentSuggestions.ticketId', '=', ticketId)
    .where('action', '=', 'draftReply' satisfies AgentAction)
    .where(
      'supportAgentSuggestions.status',
      '=',
      'pending' satisfies SuggestionStatus,
    )
    .where('supportAgentRuns.trigger', 'in', [...triggers])
    .execute();
  if (!waiting.length) return;
  await connection.query
    .updateTable('supportAgentSuggestions')
    .set({ status: 'expired' satisfies SuggestionStatus, decidedAt: now })
    .where(
      'id',
      'in',
      waiting.map((row) => str(row.id)),
    )
    .execute();
}

/**
 * A prepared draft with something to say waits in the reply box, in place of one prepared on something settled earlier
 * that nobody used. One with nothing to say leaves nothing there.
 */
export async function writePreparedDraftOutcome(
  connection: DatabaseConnection,
  run: { readonly id: string; readonly ticketId: string },
  result: {
    readonly ready: boolean;
    readonly answerable?: boolean;
    readonly gap?: string | null;
  },
  now: Date,
): Promise<void> {
  // What the knowledge base should have answered is noted whether or not there is a draft to show.
  if (result.answerable === false && result.gap)
    await noteGap(connection, run, result.gap, now);
  if (!result.ready) return;
  // Those prepared before and still waiting give way to it.
  await setAsidePreparedDrafts(
    connection,
    run.ticketId,
    PREPARED_DRAFT_TRIGGERS,
    now,
  );
  await connection.query
    .insertInto('supportAgentSuggestions')
    .values({
      id: sortableId(),
      runId: run.id,
      ticketId: run.ticketId,
      action: 'draftReply' satisfies AgentAction,
      value: run.id,
      reason: '',
      status: 'pending' satisfies SuggestionStatus,
      createdAt: now,
    })
    .execute();
}

/** How often the open tickets are read for the same problem from several customers, at most. */
/**
 * How long after a ticket comes in its look for the same problem may start, so one pass takes its triage up first. The
 * service also holds the look back while that triage is queued or running (`awaitsTriage`), since passes overlap.
 */
const SIMILAR_AFTER_TRIAGE_MS = 1000;

/**
 * Queues the look for other tickets reporting the same problem as this one, while the agents and grouping are on and
 * none is on its way for the ticket. A new ticket's follows its triage, so the tags triage sets can order what it is
 * compared with; a person's, asked from the ticket, starts at once on their word. Answers whether one was queued.
 */
export async function queueSimilar(
  connection: DatabaseConnection,
  ticketId: string,
  now: Date,
  options: {
    /** Who asked, from the ticket; absent for a ticket that just came in. */
    readonly personId?: string;
    readonly read?: AgentSettingRecord;
  } = {},
): Promise<boolean> {
  const setting = options.read ?? (await readSetting(connection, 'agent'));
  if (!setting.values.enabled || setting.values.grouping === 'off')
    return false;
  const waiting = await connection.query
    .selectFrom('supportAgentRuns')
    .select('id')
    .where('capability', '=', 'grouping' satisfies AgentCapability)
    .where('ticketId', '=', ticketId)
    .where('status', 'in', ['queued', 'running'])
    .executeTakeFirst();
  if (waiting) return false;
  await insertRun(connection, {
    capability: 'grouping',
    trigger: options.personId ? 'person' : 'ticketCreated',
    ticketId,
    settingVersion: setting.version,
    authorizedById: options.personId ?? setting.updatedById,
    now,
    ...(options.personId
      ? {}
      : { notBefore: new Date(now.getTime() + SIMILAR_AFTER_TRIAGE_MS) }),
  });
  return true;
}

/**
 * Queues the writing again of what a group's tickets share, after the group gained or lost one, inside the caller's
 * transaction: while the agents and grouping are on, two tickets or more still stand in it, and none is waiting for
 * it already, so several changes in a row are written of once. One being carried out read the tickets as they were,
 * so another follows it. The group is the run's `sourceEntryId`: it is of no one ticket. `personId` is whoever's word
 * changed the group; without one it is a look's finding, on the word of whoever turned the agents on. Answers whether
 * one was queued.
 */
export async function queueGroupBrief(
  connection: DatabaseConnection,
  groupId: string,
  now: Date,
  personId?: string,
): Promise<boolean> {
  const setting = await readSetting(connection, 'agent');
  if (!setting.values.enabled || setting.values.grouping === 'off')
    return false;
  const standing = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select('ticketId')
    .where('action', '=', 'linkTask' satisfies AgentAction)
    .where('value', '=', groupId)
    .where('status', 'in', [...IN_GROUP])
    .execute();
  if (standing.length < 2) return false;
  const waiting = await connection.query
    .selectFrom('supportAgentRuns')
    .select('id')
    .where('capability', '=', 'groupBrief' satisfies AgentCapability)
    .where('sourceEntryId', '=', groupId)
    .where('status', '=', 'queued' satisfies AgentRunStatus)
    .executeTakeFirst();
  if (waiting) return false;
  await insertRun(connection, {
    capability: 'groupBrief',
    trigger: personId ? 'person' : 'groupChanged',
    ticketId: null,
    sourceEntryId: groupId,
    settingVersion: setting.version,
    authorizedById: personId ?? setting.updatedById,
    now,
  });
  return true;
}

/**
 * Takes a ticket out of every group it stands in, inside the caller's transaction, as it is deleted or merged into
 * another: it no longer reports the problem on its own. A group left with one ticket and nothing a person said of it is
 * no group, as when a look takes its ticket out; the others stay together, and what they share is written again.
 */
export async function leaveGroups(
  connection: DatabaseConnection,
  ticketId: string,
  now: Date,
  actorId: string,
): Promise<void> {
  const query = connection.query;
  // The groups it stands in, read before its places go: each is one ticket fewer once they have.
  const stoodIn = await query
    .selectFrom('supportAgentSuggestions')
    .select('value')
    .where('action', '=', 'linkTask' satisfies AgentAction)
    .where('ticketId', '=', ticketId)
    .where('status', 'in', [...IN_GROUP])
    .execute();
  await query
    .deleteFrom('supportAgentSuggestions')
    .where('action', '=', 'linkTask' satisfies AgentAction)
    .where('ticketId', '=', ticketId)
    .execute();
  for (const groupId of new Set(stoodIn.map((row) => String(row.value)))) {
    const rest = await query
      .selectFrom('supportAgentSuggestions')
      .select(['id', 'status'])
      .where('action', '=', 'linkTask' satisfies AgentAction)
      .where('value', '=', groupId)
      .execute();
    const standing = rest.filter((row) => row.status !== 'rejected');
    if (standing.length <= 1 && standing.length === rest.length) {
      await query
        .deleteFrom('supportAgentSuggestions')
        .where('action', '=', 'linkTask' satisfies AgentAction)
        .where('value', '=', groupId)
        .execute();
      await query
        .deleteFrom('supportAgentGroups')
        .where('id', '=', groupId)
        .execute();
    } else await queueGroupBrief(connection, groupId, now, actorId);
  }
}

/**
 * A ticket's place in a group, while it stands: `pending` as the look found it, or `accepted` where a person put it
 * there, by saying a ticket the look was not sure of does report the same problem (or, before, by linking a task
 * from the card). The figures of how often the look was right count only what the look itself placed.
 */
export const IN_GROUP: readonly SuggestionStatus[] = ['pending', 'accepted'];

/**
 * Records that a ticket reports the same problem as others, inside the caller's transaction. A group is the problem,
 * and each ticket's `linkTask` suggestion is its place in it (`value` the group): `pending` while its owner has not
 * said otherwise, `accepted` once they linked it to a task from the card, `rejected` when they said it is not the same
 * thing, which keeps that ticket out of that group, whatever a look finds, and leaves every other problem open to it.
 *
 * The tickets found join the group most of them already belong to, so a problem keeps one group as tickets come in,
 * rather than a new one each time; with none, a group is made of the ticket judged and those found. A ticket belongs
 * to one group at a time. A group needs two tickets to stand. Answers the group and how many tickets joined it, or
 * null when nothing was written.
 *
 * Only a finding that is sure is written. One that is not, similar symptoms whose cause may differ, is no group:
 * shown to every ticket of it, it would ask each owner to read the others for what may be nothing, and it would count
 * as held for being left alone. It stays in the run that made it, where how often such findings were right can be
 * looked up.
 *
 * Tickets found that stand in different groups say those groups are one problem, and they are made one: the others'
 * tickets move into the group most of the tickets found stand in, which keeps its name, and a group left empty is
 * deleted. Never against a person's word: where a ticket standing in one group was taken out of the other, the two
 * stay apart. What a person took out of a group that moves stays taken out of the one it moves into.
 *
 * A person's later word undoes their earlier one: with `personId`, a ticket of these that was taken out of the group
 * another of them stands in is put back, its taking out forgotten. It is the one way back from a ticket taken out by
 * mistake, and it leaves no pair of tickets a person can be shown and may not put together.
 */
export async function writeSimilarOutcome(
  connection: DatabaseConnection,
  runId: string,
  ticketId: string,
  found: {
    readonly theme: string;
    readonly reason: string;
    readonly ticketIds: readonly string[];
    readonly confidence: GroupingConfidence;
  },
  now: Date,
  /** The person whose word it is, where the look itself was not sure: the places made are theirs, not the look's. */
  personId?: string,
): Promise<{ readonly groupId: string; readonly added: number } | null> {
  if (found.confidence !== 'certain') return null;
  const ids = [...new Set([ticketId, ...found.ticketIds])];
  if (ids.length < 2) return null;
  const rows = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select(['id', 'ticketId', 'value', 'status'])
    .where('action', '=', 'linkTask' satisfies AgentAction)
    .where('ticketId', 'in', ids)
    .where('status', 'in', [...IN_GROUP, 'rejected'])
    .execute();
  const placed = new Map<string, string>();
  for (const row of rows)
    if (row.status !== 'rejected')
      placed.set(str(row.ticketId), str(row.value));
  // The person says these report one problem: where one of them was taken out of the group another stands in, that
  // is what they take back, and the look's own finding never does.
  const standingIn = new Set(placed.values());
  const takenBack = personId
    ? rows.filter(
        (row) => row.status === 'rejected' && standingIn.has(str(row.value)),
      )
    : [];
  if (takenBack.length)
    await connection.query
      .deleteFrom('supportAgentSuggestions')
      .where(
        'id',
        'in',
        takenBack.map((row) => str(row.id)),
      )
      .execute();
  const turnedDown = new Map<string, Set<string>>();
  for (const row of rows) {
    if (row.status !== 'rejected' || takenBack.includes(row)) continue;
    const ticket = str(row.ticketId);
    const groups = turnedDown.get(ticket) ?? new Set<string>();
    groups.add(str(row.value));
    turnedDown.set(ticket, groups);
  }
  // The group most of them are in already, the newest of those when it is a tie.
  const counts = new Map<string, number>();
  for (const group of placed.values())
    counts.set(group, (counts.get(group) ?? 0) + 1);
  const existing = [...counts.entries()].sort(
    ([a, countA], [b, countB]) => countB - countA || (a < b ? 1 : -1),
  )[0]?.[0];
  // Its owner said it is not this problem: it is not asked again, whoever else reports it.
  if (existing && turnedDown.get(ticketId)?.has(existing)) return null;
  const moved = existing
    ? await mergeGroups(
        connection,
        existing,
        [...new Set(placed.values())].filter((group) => group !== existing),
      )
    : 0;
  const joining = ids.filter(
    (id) => !placed.has(id) && !(existing && turnedDown.get(id)?.has(existing)),
  );
  if (!joining.length) {
    if (!(existing && moved)) return null;
    await dropSettledDoubts(connection, existing);
    await queueGroupBrief(connection, existing, now, personId);
    return { groupId: existing, added: moved };
  }
  // A new group stands on two tickets: one alone reports nothing in common.
  if (!existing && joining.length < 2) return null;
  const groupId = existing ?? sortableId();
  if (!existing)
    await connection.query
      .insertInto('supportAgentGroups')
      .values({
        id: groupId,
        runId,
        theme: found.theme,
        reason: found.reason,
        taskId: null,
        confidence: found.confidence,
        createdAt: now,
      })
      .execute();
  for (const id of joining)
    await connection.query
      .insertInto('supportAgentSuggestions')
      .values({
        id: sortableId(),
        runId,
        ticketId: id,
        action: 'linkTask' satisfies AgentAction,
        value: groupId,
        reason: found.reason,
        ...(personId
          ? {
              status: 'accepted' satisfies SuggestionStatus,
              decidedById: personId,
              decidedAt: now,
            }
          : { status: 'pending' satisfies SuggestionStatus }),
        createdAt: now,
      })
      .execute();
  await dropSettledDoubts(connection, groupId);
  // A group the look just made is described by the look, of exactly these tickets. One that was there before now
  // holds more than its description spoke of, and one a person made by their word has none: written again.
  if (existing || personId)
    await queueGroupBrief(connection, groupId, now, personId);
  return { groupId, added: joining.length + moved };
}

/**
 * Of the tickets a look found to report the same problem as this one, those that stand in one group with it once the
 * look is written: what the look concluded, whichever look put each of them there. A look that joins a group, or finds
 * again the tickets it already stands with, places few of them or none itself. None where a person's word kept this
 * ticket out of their group.
 */
export async function standingWith(
  connection: DatabaseConnection,
  ticketId: string,
  ticketIds: readonly string[],
): Promise<string[]> {
  if (!ticketIds.length) return [];
  const rows = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select(['ticketId', 'value'])
    .where('action', '=', 'linkTask' satisfies AgentAction)
    .where('ticketId', 'in', [ticketId, ...ticketIds])
    .where('status', 'in', IN_GROUP)
    .execute();
  const own = rows.find((row) => str(row.ticketId) === ticketId)?.value;
  if (!own) return [];
  const together = new Set(
    rows.filter((row) => row.value === own).map((row) => str(row.ticketId)),
  );
  return ticketIds.filter((id) => together.has(id));
}

/**
 * Drops what a look left unanswered between tickets that stand in one group by now: whether they report the same
 * problem is settled, so nobody is asked, and it does not go on counting as waiting for an answer.
 */
async function dropSettledDoubts(
  connection: DatabaseConnection,
  groupId: string,
): Promise<void> {
  const members = (
    await connection.query
      .selectFrom('supportAgentSuggestions')
      .select('ticketId')
      .where('action', '=', 'linkTask' satisfies AgentAction)
      .where('value', '=', groupId)
      .where('status', 'in', IN_GROUP)
      .execute()
  ).map((row) => str(row.ticketId));
  if (members.length < 2) return;
  await connection.query
    .deleteFrom('supportAgentSuggestions')
    .where('action', '=', 'maybeSame' satisfies AgentAction)
    .where('status', '=', 'pending' satisfies SuggestionStatus)
    .where('ticketId', 'in', members)
    .where('value', 'in', members)
    .execute();
}

/**
 * Takes a ticket out of the group it stands in when a look a person asked for read tickets of that group and was sure
 * of none of them, inside the caller's transaction. Whoever asks for another look means to see what that look found:
 * a group left standing under the new time would say it was found again. Answers whether the ticket left.
 *
 * `shown` are the tickets the look read and `found` those it is sure report the same problem. A group none of whose
 * tickets was read is not judged, and stays: its tickets may be too old or too many to have been among those shown.
 *
 * It is the look correcting itself, not a person's word: the ticket's place is deleted rather than marked taken out,
 * so it counts as no rejection and a later look may put it back. The others stay together; one left alone, with
 * nobody taken out of the group to remember, goes with its group, which reports nothing in common any more.
 *
 * Never against a person's word: a ticket stays with one a person said reports the same problem as it does.
 */
export async function leaveUnfoundGroup(
  connection: DatabaseConnection,
  ticketId: string,
  shown: readonly string[],
  found: readonly string[],
): Promise<boolean> {
  const own = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select(['id', 'value'])
    .where('action', '=', 'linkTask' satisfies AgentAction)
    .where('ticketId', '=', ticketId)
    .where('status', 'in', IN_GROUP)
    .executeTakeFirst();
  if (!own) return false;
  const groupId = str(own.value);
  const rest = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select(['id', 'ticketId', 'status'])
    .where('action', '=', 'linkTask' satisfies AgentAction)
    .where('value', '=', groupId)
    .where('ticketId', '!=', ticketId)
    .where('status', 'in', [...IN_GROUP, 'rejected'])
    .execute();
  const standing = rest.filter((row) => row.status !== 'rejected');
  const read = new Set(shown);
  if (!standing.some((row) => read.has(str(row.ticketId)))) return false;
  const sure = new Set(found);
  if (standing.some((row) => sure.has(str(row.ticketId)))) return false;
  // A person said one of them reports the same problem as this ticket: a look that doubts it does not undo that.
  const { same } = await saidOf(connection, ticketId);
  if (standing.some((row) => same.has(str(row.ticketId)))) return false;
  const alone = standing.length <= 1 && standing.length === rest.length;
  await connection.query
    .deleteFrom('supportAgentSuggestions')
    .where('id', 'in', [
      str(own.id),
      ...(alone ? standing.map((row) => str(row.id)) : []),
    ])
    .execute();
  if (alone)
    await connection.query
      .deleteFrom('supportAgentGroups')
      .where('id', '=', groupId)
      .execute();
  // The others stay together, one ticket fewer: what they share is written again.
  else await queueGroupBrief(connection, groupId, new Date());
  return true;
}

/**
 * What people have said of this ticket and others the look was not sure of, whichever of the two the look was on:
 * `same` are the tickets said to report the same problem, `apart` those said not to.
 */
export async function saidOf(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<{ readonly same: Set<string>; readonly apart: Set<string> }> {
  const rows = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select(['ticketId', 'value', 'status'])
    .where('action', '=', 'maybeSame' satisfies AgentAction)
    .where('status', 'in', ['accepted', 'rejected'])
    .where((eb) =>
      eb.or([eb('ticketId', '=', ticketId), eb('value', '=', ticketId)]),
    )
    .execute();
  const same = new Set<string>();
  const apart = new Set<string>();
  for (const row of rows) {
    const other =
      str(row.ticketId) === ticketId ? str(row.value) : str(row.ticketId);
    (row.status === 'accepted' ? same : apart).add(other);
  }
  return { same, apart };
}

/**
 * Records the tickets a look was not sure report the same problem as the one judged, inside the caller's
 * transaction: one `maybeSame` suggestion each (`value` the other ticket), `pending` until a person says it is the
 * same problem (`accepted`, which puts the two together) or is not (`rejected`, which is remembered). They are shown
 * on the ticket judged alone, as leads: no group is made of them, so nobody else is asked to read anything.
 *
 * Each look says anew what it doubts: what an earlier one left unanswered goes first, whatever this one found. A
 * ticket a person already answered for is not asked about again, and neither is one standing in the judged ticket's
 * own group. Answers how many were recorded.
 */
export async function writeMaybeSame(
  connection: DatabaseConnection,
  runId: string,
  ticketId: string,
  ticketIds: readonly string[],
  reason: string,
  now: Date,
): Promise<number> {
  await connection.query
    .deleteFrom('supportAgentSuggestions')
    .where('action', '=', 'maybeSame' satisfies AgentAction)
    .where('ticketId', '=', ticketId)
    .where('status', '=', 'pending' satisfies SuggestionStatus)
    .execute();
  const others = [...new Set(ticketIds)].filter((id) => id !== ticketId);
  if (!others.length) return 0;
  const { same, apart } = await saidOf(connection, ticketId);
  const places = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select(['ticketId', 'value'])
    .where('action', '=', 'linkTask' satisfies AgentAction)
    .where('ticketId', 'in', [ticketId, ...others])
    .where('status', 'in', IN_GROUP)
    .execute();
  const groupOf = new Map(
    places.map((row) => [str(row.ticketId), str(row.value)]),
  );
  const own = groupOf.get(ticketId);
  const asked = others.filter(
    (id) =>
      !same.has(id) && !apart.has(id) && !(own && groupOf.get(id) === own),
  );
  for (const other of asked)
    await connection.query
      .insertInto('supportAgentSuggestions')
      .values({
        id: sortableId(),
        runId,
        ticketId,
        action: 'maybeSame' satisfies AgentAction,
        value: other,
        reason,
        status: 'pending' satisfies SuggestionStatus,
        createdAt: now,
      })
      .execute();
  return asked.length;
}

/**
 * Moves the tickets of other groups into one, and answers how many standing tickets moved. A group is left as it is
 * when a ticket standing in it was taken out of the target, or one standing in the target was taken out of it: a
 * person said those do not report one problem. Tickets taken out of a group that moves stay taken out of the target.
 */
async function mergeGroups(
  connection: DatabaseConnection,
  target: string,
  sources: readonly string[],
): Promise<number> {
  if (!sources.length) return 0;
  const rows = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select(['id', 'ticketId', 'value', 'status'])
    .where('action', '=', 'linkTask' satisfies AgentAction)
    .where('value', 'in', [target, ...sources])
    .where('status', 'in', [...IN_GROUP, 'rejected'])
    .execute();
  const out = (row: (typeof rows)[number]) => row.status === 'rejected';
  // Where each ticket is in the target: standing there, or taken out of it.
  const inTarget = new Map(
    rows
      .filter((row) => row.value === target)
      .map((row) => [str(row.ticketId), out(row)]),
  );
  let moved = 0;
  for (const source of sources) {
    const members = rows.filter((row) => row.value === source);
    const apart = members.some((row) => {
      const there = inTarget.get(str(row.ticketId));
      return there !== undefined && there !== out(row);
    });
    if (apart) continue;
    // Taken out of both already: one record of it is enough, and that row stays where it is.
    const moving = members.filter((row) => !inTarget.has(str(row.ticketId)));
    for (const row of moving) {
      await connection.query
        .updateTable('supportAgentSuggestions')
        .set({ value: target })
        .where('id', '=', str(row.id))
        .execute();
      inTarget.set(str(row.ticketId), out(row));
      if (!out(row)) moved += 1;
    }
    if (moving.length === members.length)
      await connection.query
        .deleteFrom('supportAgentGroups')
        .where('id', '=', source)
        .execute();
  }
  return moved;
}

/** How often replies are reviewed, at most, and how many each time. */
export const REVIEW_EVERY_MS = 60 * 60 * 1000;
const MOST_REVIEWS_PER_PASS = 10;
const REVIEW_LOOKBACK_MS = 24 * 60 * 60 * 1000;

/**
 * Queues reviews of the replies an agent sent customers by itself in the last day that nobody has reviewed: the check
 * after sending that sending directly carries, a poor one counting against it (`writeReviewOutcome`). An agent's reply
 * is only ever one it sent directly, a draft a colleague sent being the colleague's, so there is nothing to review until
 * the automatic reply sends, and no switch of its own. Colleagues' replies are not reviewed. Only while the agents are on.
 */
export async function queueReviews(
  connection: DatabaseConnection,
  now: Date,
): Promise<number> {
  const setting = await readSetting(connection, 'agent');
  if (!setting.values.enabled) return 0;
  const last = await connection.query
    .selectFrom('supportAgentRuns')
    .select('createdAt')
    .where('capability', '=', 'review' satisfies AgentCapability)
    .orderBy('createdAt', 'desc')
    .limit(1)
    .executeTakeFirst();
  const lastAt = toDate(last?.createdAt);
  if (lastAt && now.getTime() - lastAt.getTime() < REVIEW_EVERY_MS) return 0;
  const recent = async (actorType: string, limit: number) => {
    const candidates = await connection.query
      .selectFrom('ticketEntries')
      .select(['id', 'ticketId'])
      .where('type', '=', 'reply')
      .where('customerVisible', '=', true)
      .where('actorType', '=', actorType)
      .where('at', '>=', new Date(now.getTime() - REVIEW_LOOKBACK_MS))
      .orderBy('id', 'desc')
      .limit(limit * 5)
      .execute();
    if (!candidates.length) return [];
    const done = await connection.query
      .selectFrom('supportAgentRuns')
      .select('sourceEntryId')
      .where('capability', '=', 'review' satisfies AgentCapability)
      .where(
        'sourceEntryId',
        'in',
        candidates.map((row) => str(row.id)),
      )
      .execute();
    const seen = new Set(done.map((row) => str(row.sourceEntryId)));
    return candidates.filter((row) => !seen.has(str(row.id))).slice(0, limit);
  };
  const agents = await recent('agent', MOST_REVIEWS_PER_PASS);
  for (const entry of agents)
    await insertRun(connection, {
      capability: 'review',
      trigger: 'schedule',
      ticketId: str(entry.ticketId),
      settingVersion: setting.version,
      authorizedById: setting.updatedById,
      sourceEntryId: str(entry.id),
      now,
    });
  return agents.length;
}

/** A review at or under this counts against letting the agent send, as a reply marked wrong does. */
export const POOR_REVIEW_SCORE = 2;

/** Keeps the review; a poor one of a reply the agent sent itself counts against it sending again. */
export async function writeReviewOutcome(
  connection: DatabaseConnection,
  run: {
    readonly id: string;
    readonly ticketId: string;
    readonly entryId: string;
  },
  subject: {
    readonly authorType: 'person' | 'agent';
    readonly authorId: string | null;
    readonly agentRunId: string | null;
  },
  review: {
    readonly score: number;
    readonly issues: readonly {
      readonly kind: string;
      readonly note: string;
    }[];
  },
  now: Date,
): Promise<void> {
  await connection.query
    .insertInto('supportReplyReviews')
    .values({
      id: sortableId(),
      runId: run.id,
      ticketId: run.ticketId,
      entryId: run.entryId,
      authorType: subject.authorType,
      authorId: subject.authorId,
      score: review.score,
      issues: JSON.stringify(review.issues),
      createdAt: now,
    })
    .execute();
  if (subject.agentRunId && review.score <= POOR_REVIEW_SCORE)
    await connection.query
      .updateTable('supportAgentSuggestions')
      .set({ status: 'rejected' satisfies SuggestionStatus, decidedAt: now })
      .where('runId', '=', subject.agentRunId)
      .where('action', '=', 'customerReply' satisfies AgentAction)
      .where('status', '=', 'sent' satisfies SuggestionStatus)
      .execute();
}

/**
 * Queues the week's summary when the agents and insights are on, none is waiting, a week has passed since the last, and
 * tickets came in meanwhile.
 */
export async function queueInsight(
  connection: DatabaseConnection,
  now: Date,
  week: number,
): Promise<boolean> {
  const setting = await readSetting(connection, 'agent');
  if (!setting.values.enabled || setting.values.insights === 'off')
    return false;
  const last = await connection.query
    .selectFrom('supportAgentRuns')
    .select(['status', 'createdAt'])
    .where('capability', '=', 'insight' satisfies AgentCapability)
    .orderBy('createdAt', 'desc')
    .limit(1)
    .executeTakeFirst();
  if (last?.status === 'queued' || last?.status === 'running') return false;
  const lastAt = toDate(last?.createdAt);
  if (lastAt && now.getTime() - lastAt.getTime() < week) return false;
  const fresh = await connection.query
    .selectFrom('tickets')
    .select('id')
    .where('createdAt', '>=', new Date(now.getTime() - week))
    .limit(1)
    .execute();
  if (!fresh.length) return false;
  await insertRun(connection, {
    capability: 'insight',
    trigger: 'schedule',
    ticketId: null,
    settingVersion: setting.version,
    authorizedById: setting.updatedById,
    now,
  });
  return true;
}

/** Keeps the week's summary. */
export async function writeInsightOutcome(
  connection: DatabaseConnection,
  runId: string,
  insight: {
    readonly periodStart: Date;
    readonly periodEnd: Date;
    readonly tickets: number;
    readonly previousTickets: number;
    readonly themes: readonly {
      readonly theme: string;
      readonly note: string;
      readonly ticketIds: readonly string[];
    }[];
    readonly spikes: readonly {
      readonly companyId: string;
      readonly tickets: number;
      readonly usual: number;
    }[];
  },
  now: Date,
): Promise<void> {
  // Only what is still here when it is kept: the tickets and companies it read may have gone while it ran, as when
  // a demo dataset is removed then. A theme left with no ticket goes, and a week left with nothing it found, though it
  // found something, is not kept, as it would count tickets and name companies that are not there.
  const cited = [
    ...new Set(insight.themes.flatMap((theme) => theme.ticketIds)),
  ];
  const standing = new Set(
    cited.length
      ? (
          await connection.query
            .selectFrom('tickets')
            .select('id')
            .where('id', 'in', cited)
            .execute()
        ).map((row) => str(row.id))
      : [],
  );
  const named = insight.spikes.map((spike) => spike.companyId);
  const present = new Set(
    named.length
      ? (
          await connection.query
            .selectFrom('companies')
            .select('id')
            .where('id', 'in', named)
            .execute()
        ).map((row) => str(row.id))
      : [],
  );
  const themes = insight.themes
    .map((theme) => ({
      ...theme,
      ticketIds: theme.ticketIds.filter((id) => standing.has(id)),
    }))
    .filter((theme) => theme.ticketIds.length);
  const spikes = insight.spikes.filter((spike) => present.has(spike.companyId));
  if (
    (insight.themes.length || insight.spikes.length) &&
    !themes.length &&
    !spikes.length
  )
    return;
  insight = { ...insight, themes, spikes };
  await connection.query
    .insertInto('supportInsights')
    .values({
      id: sortableId(),
      runId,
      periodStart: insight.periodStart,
      periodEnd: insight.periodEnd,
      tickets: insight.tickets,
      previousTickets: insight.previousTickets,
      themes: JSON.stringify(insight.themes),
      spikes: JSON.stringify(insight.spikes),
      createdAt: now,
    })
    .execute();
  // Owners were told of a jump until 2026-11-30, when the user dropped it: the week's summary still names them.
}
