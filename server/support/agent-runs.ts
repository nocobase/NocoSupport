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
  'followUp',
  'grouping',
  'review',
  'insight',
  'nextStep',
  'translate',
  'translateReply',
  'translateAck',
  'investigation',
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
  'draftReply',
  'customerReply',
  'followUpReply',
  'linkTask',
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
export type ApprovalRequest = (typeof APPROVAL_REQUESTS)[number];
/** Drafts of a reply, which a person decides by sending them, changed or not, from the composer. */
export const REPLY_ACTIONS = [
  'draftReply',
  'customerReply',
  'followUpReply',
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
    readonly trigger: AgentTrigger;
    readonly now: Date;
  },
): Promise<void> {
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
      attempts: 0,
      nextAttemptAt: values.now,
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
  // A request only an approval can grant, such as a refund: prepared as one for the owner to start.
  'approval',
] as const;
export type HandoffReason = (typeof HANDOFF_REASONS)[number];

/** Queues a reply to prepare, once: a customer writing twice in a row gets one, read after both. */
async function queueCustomerReply(
  connection: DatabaseConnection,
  ticketId: string,
  now: Date,
  trigger: AgentTrigger = 'customerMessage',
  read?: AgentSettingRecord,
): Promise<void> {
  const setting = read ?? (await readSetting(connection, 'agent'));
  if (!setting.values.enabled || setting.values.customerAgent === 'off') return;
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
 * Queues the work a new ticket owes the agents, if they are on: triage, and, when it came from a customer rather than
 * from a colleague entering it, a reply and an investigation.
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
    await queueTranslation(savepoint, ticketId, null, now, undefined, setting);
    if (source !== 'manual') {
      await queueCustomerReply(
        savepoint,
        ticketId,
        now,
        'ticketCreated',
        setting,
      );
      await queueInvestigation(savepoint, ticketId, now, setting);
    }
  });
}

/**
 * Queues the look into a new ticket a customer sent, while investigation is on and a model is chosen: one queued row,
 * in the ticket's own transaction. It runs on the word of whoever turned it on, and reads only what they may.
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
  });
}

/**
 * Queues the translation of what a customer wrote, a ticket's opening (`entryId` null) or one of their messages, while
 * translating is on. Whether it needs translating is the run's to find, as the language is.
 */
async function queueTranslation(
  connection: DatabaseConnection,
  ticketId: string,
  entryId: string | null,
  now: Date,
  personId?: string,
  read?: AgentSettingRecord,
): Promise<void> {
  const setting = read ?? (await readSetting(connection, 'agent'));
  if (!setting.values.enabled || setting.values.translate === 'off') return;
  await insertRun(connection, {
    capability: 'translate',
    trigger: personId
      ? 'person'
      : entryId
        ? 'customerMessage'
        : 'ticketCreated',
    ticketId,
    settingVersion: setting.version,
    authorizedById: personId ?? setting.updatedById,
    sourceEntryId: entryId,
    now,
  });
}

/**
 * Translates what a customer wrote once more, at a colleague's asking (a translation that failed or reads poorly): queued
 * as the first one was, unless one is already on its way. False when translating is off.
 */
export async function queueTranslationAgain(
  connection: DatabaseConnection,
  ticketId: string,
  entryId: string | null,
  now: Date,
  personId?: string,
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
  await queueTranslation(connection, ticketId, entryId, now, personId);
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
  entryId?: string,
  options: { readonly translate?: boolean } = {},
): Promise<void> {
  await contained(connection, ticketId, async (savepoint) => {
    if (entryId && options.translate !== false)
      await queueTranslation(savepoint, ticketId, entryId, now);
    // A reply prepared before this message answers the wrong thing.
    await savepoint.query
      .updateTable('supportAgentSuggestions')
      .set({ status: 'expired' satisfies SuggestionStatus, decidedAt: now })
      .where('ticketId', '=', ticketId)
      .where('status', '=', 'pending')
      .where('action', '=', 'customerReply' satisfies AgentAction)
      .execute();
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
    await connection.query
      .insertInto('supportKnowledgeGaps')
      .values({
        id: sortableId(),
        ticketId: run.ticketId,
        runId: run.id,
        question: result.gap,
        status: 'open',
        createdAt: now,
      })
      .execute();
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
    .where('capability', 'in', ['draft', 'reply', 'followUp'])
    .executeTakeFirst();
  if (!run) return null;
  const draft = parseJson<{ text?: unknown }>(run.result);
  const { updatedCount } = await connection.query
    .updateTable('supportAgentSuggestions')
    .set({
      status: (str(draft?.text).trim() === content.trim()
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
 * Records what a customer agent prepared. While it is only trying, nothing reaches anyone: the run keeps it, to be judged.
 * Otherwise a draft waits in the reply box, and a handover tells the owner why a person should take it.
 */
export async function writeCustomerReplyOutcome(
  connection: DatabaseConnection,
  run: { readonly id: string; readonly ticketId: string },
  result: {
    readonly text: string;
    readonly gap: string | null;
    readonly answerable: boolean;
    readonly handoff: { readonly reason: string; readonly note: string } | null;
    readonly request?: {
      readonly item: string;
      readonly summary: string;
    } | null;
  },
  mode: 'test' | 'suggest',
  now: Date,
): Promise<void> {
  if (mode === 'test') return;
  if (result.handoff) {
    // What it sent last did not settle it: that counts against sending.
    await connection.query
      .updateTable('supportAgentSuggestions')
      .set({ status: 'rejected' satisfies SuggestionStatus, decidedAt: now })
      .where('ticketId', '=', run.ticketId)
      .where('action', '=', 'customerReply' satisfies AgentAction)
      .where('status', '=', 'sent' satisfies SuggestionStatus)
      .execute();
    // A request an approval grants is prepared as one, in place of what was asked before.
    if (result.request) {
      await connection.query
        .updateTable('supportAgentSuggestions')
        .set({ status: 'expired' satisfies SuggestionStatus, decidedAt: now })
        .where('ticketId', '=', run.ticketId)
        .where('action', '=', 'requestApproval' satisfies AgentAction)
        .where('status', '=', 'pending' satisfies SuggestionStatus)
        .execute();
      await connection.query
        .insertInto('supportAgentSuggestions')
        .values({
          id: sortableId(),
          runId: run.id,
          ticketId: run.ticketId,
          action: 'requestApproval' satisfies AgentAction,
          value: result.request.item,
          reason: result.request.summary,
          status: 'pending' satisfies SuggestionStatus,
          createdAt: now,
        })
        .execute();
    }
    const ticket = await connection.query
      .selectFrom('tickets')
      .select(['number', 'title', 'ownerId'])
      .where('id', '=', run.ticketId)
      .executeTakeFirst();
    // Nobody owns it yet: it waits in the queue, where the ticket's page says the same.
    if (!ticket?.ownerId) return;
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
  if (!result.answerable && result.gap)
    await connection.query
      .insertInto('supportKnowledgeGaps')
      .values({
        id: sortableId(),
        ticketId: run.ticketId,
        runId: run.id,
        question: result.gap,
        status: 'open',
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
export const HELD_REASONS = ['trust', 'personReplied', 'notGrounded'] as const;
export type HeldReason = (typeof HELD_REASONS)[number];

const AGENT_REPLY_NOTE = {
  'zh-CN': '——\n这条回复由 AI 根据帮助中心生成。如需人工处理，请回复“转人工”。',
  'en-US':
    '—\nThis reply was written by AI from our help center. Reply “human” to reach a person.',
} as const;

/**
 * A reply the agent sends says so in its own words, since email and chat show no badge. In the reply's language, which
 * the skill writes in the customer's.
 */
export function markedAsAgents(text: string): string {
  const note = /[\u3400-\u9fff]/u.test(text)
    ? AGENT_REPLY_NOTE['zh-CN']
    : AGENT_REPLY_NOTE['en-US'];
  return `${text.trim()}\n\n${note}`;
}

/**
 * A task is done: each open ticket it was done for gets a follow-up to draft, if the agents are on and following up is.
 * Once per ticket while one waits. Contained, so the task's completion never fails on it.
 */
/** An approval on a ticket was decided: the ticket gets a follow-up to draft, as when a task is done for it. */
export async function queueFollowUp(
  connection: DatabaseConnection,
  ticketId: string,
  now: Date,
): Promise<void> {
  await contained(connection, ticketId, async (savepoint) => {
    const setting = await readSetting(savepoint, 'agent');
    if (!setting.values.enabled || setting.values.followUp === 'off') return;
    const ticket = await savepoint.query
      .selectFrom('tickets')
      .select('id')
      .where('id', '=', ticketId)
      .where('status', '!=', 'done')
      .where('mergedIntoId', 'is', null)
      .executeTakeFirst();
    if (!ticket) return;
    const waiting = await savepoint.query
      .selectFrom('supportAgentRuns')
      .select('id')
      .where('ticketId', '=', ticketId)
      .where('capability', '=', 'followUp' satisfies AgentCapability)
      .where('status', '=', 'queued' satisfies AgentRunStatus)
      .limit(1)
      .execute();
    if (waiting.length) return;
    await insertRun(savepoint, {
      capability: 'followUp',
      trigger: 'approvalDecided',
      ticketId,
      settingVersion: setting.version,
      authorizedById: setting.updatedById,
      now,
    });
  });
}

export async function queueFollowUps(
  connection: DatabaseConnection,
  taskId: string,
  now: Date,
): Promise<void> {
  await contained(connection, taskId, async (savepoint) => {
    const setting = await readSetting(savepoint, 'agent');
    if (!setting.values.enabled || setting.values.followUp === 'off') return;
    const tickets = await savepoint.query
      .selectFrom('ticketTaskLinks')
      .innerJoin('tickets', 'tickets.id', 'ticketTaskLinks.ticketId')
      .select('tickets.id')
      .where('ticketTaskLinks.taskId', '=', taskId)
      .where('tickets.status', '!=', 'done')
      .where('tickets.mergedIntoId', 'is', null)
      .execute();
    for (const ticket of tickets) {
      const ticketId = str(ticket.id);
      const waiting = await savepoint.query
        .selectFrom('supportAgentRuns')
        .select('id')
        .where('ticketId', '=', ticketId)
        .where('capability', '=', 'followUp' satisfies AgentCapability)
        .where('status', '=', 'queued' satisfies AgentRunStatus)
        .limit(1)
        .execute();
      if (waiting.length) continue;
      await insertRun(savepoint, {
        capability: 'followUp',
        trigger: 'taskCompleted',
        ticketId,
        settingVersion: setting.version,
        authorizedById: setting.updatedById,
        now,
      });
    }
  });
}

/** A follow-up with something to say waits in the reply box, in place of one drafted for an earlier task. */
export async function writeFollowUpOutcome(
  connection: DatabaseConnection,
  run: { readonly id: string; readonly ticketId: string },
  result: { readonly text: string; readonly ready: boolean },
  now: Date,
): Promise<void> {
  if (!result.ready) return;
  await connection.query
    .updateTable('supportAgentSuggestions')
    .set({ status: 'expired' satisfies SuggestionStatus, decidedAt: now })
    .where('ticketId', '=', run.ticketId)
    .where('action', '=', 'followUpReply' satisfies AgentAction)
    .where('status', '=', 'pending' satisfies SuggestionStatus)
    .execute();
  await connection.query
    .insertInto('supportAgentSuggestions')
    .values({
      id: sortableId(),
      runId: run.id,
      ticketId: run.ticketId,
      action: 'followUpReply' satisfies AgentAction,
      value: run.id,
      reason: '',
      status: 'pending' satisfies SuggestionStatus,
      createdAt: now,
    })
    .execute();
}

/** How often the open tickets are read for the same problem from several customers, at most. */
export const GROUPING_EVERY_MS = 60 * 60 * 1000;

/**
 * Queues a grouping run when the agents and grouping are on, none is waiting, and a ticket has come in since the last
 * one: with nothing new, the answer would be the same.
 */
export async function queueGrouping(
  connection: DatabaseConnection,
  now: Date,
): Promise<boolean> {
  const setting = await readSetting(connection, 'agent');
  if (!setting.values.enabled || setting.values.grouping === 'off')
    return false;
  const last = await connection.query
    .selectFrom('supportAgentRuns')
    .select(['status', 'createdAt'])
    .where('capability', '=', 'grouping' satisfies AgentCapability)
    .orderBy('createdAt', 'desc')
    .limit(1)
    .executeTakeFirst();
  if (last?.status === 'queued' || last?.status === 'running') return false;
  if (last) {
    const since = toDate(last.createdAt) ?? now;
    if (now.getTime() - since.getTime() < GROUPING_EVERY_MS) return false;
    const fresh = await connection.query
      .selectFrom('tickets')
      .select('id')
      .where('createdAt', '>', since)
      .limit(1)
      .execute();
    if (!fresh.length) return false;
  }
  await insertRun(connection, {
    capability: 'grouping',
    trigger: 'schedule',
    ticketId: null,
    settingVersion: setting.version,
    authorizedById: setting.updatedById,
    now,
  });
  return true;
}

function sameOtherMembers(
  ticketId: string,
  candidates: ReadonlySet<string>,
  previous: ReadonlySet<string>,
): boolean {
  let shared = 0;
  for (const id of previous)
    if (id !== ticketId && candidates.has(id)) shared += 1;
  // Both sets contain this ticket. Compare the intersection and union of their other members.
  const union = candidates.size + previous.size - shared - 2;
  return shared > 0 && shared * 2 >= union;
}

/** Records groups inside the caller's transaction, asking only tickets without a pending or matching rejection. */
export async function writeGroupingOutcome(
  connection: DatabaseConnection,
  runId: string,
  groups: readonly {
    readonly theme: string;
    readonly reason: string;
    readonly ticketIds: readonly string[];
    readonly taskId: string | null;
    readonly confidence: GroupingConfidence;
  }[],
  now: Date,
): Promise<number> {
  const ticketIds = [...new Set(groups.flatMap((group) => group.ticketIds))];
  if (!ticketIds.length) return 0;
  const candidatesWithoutTask = new Set(
    groups.flatMap((group) => (group.taskId ? [] : group.ticketIds)),
  );
  const asked = await connection.query
    .selectFrom('supportAgentSuggestions as suggestion')
    .leftJoin(
      'supportAgentGroups as previous',
      'previous.id',
      'suggestion.value',
    )
    .leftJoin('tasks as task', 'task.id', 'previous.taskId')
    .select([
      'suggestion.ticketId as ticketId',
      'suggestion.status as status',
      'suggestion.decidedAt as decidedAt',
      'previous.id as groupId',
      'previous.taskId as taskId',
      'task.createdAt as taskCreatedAt',
    ])
    .where('suggestion.action', '=', 'linkTask' satisfies AgentAction)
    .where('suggestion.status', 'in', ['pending', 'rejected'])
    .where('suggestion.ticketId', 'in', ticketIds)
    .execute();
  const pending = new Set<string>();
  const rejected = new Map<
    string,
    { groupId: string; taskId: string; hadNoTask: boolean }[]
  >();
  const rejectedWithoutTask = new Set<string>();
  for (const row of asked) {
    const ticketId = str(row.ticketId);
    if (row.status === 'pending') pending.add(ticketId);
    else if (row.groupId) {
      // Another member may have accepted the proposal and created its task after this owner rejected it.
      const created = toDate(row.taskCreatedAt);
      const decided = toDate(row.decidedAt);
      const taskId = str(row.taskId);
      const groupId = str(row.groupId);
      const hadNoTask =
        !taskId || Boolean(created && decided && created > decided);
      const history = rejected.get(ticketId) ?? [];
      history.push({ groupId, taskId, hadNoTask });
      rejected.set(ticketId, history);
      if (hadNoTask && candidatesWithoutTask.has(ticketId))
        rejectedWithoutTask.add(groupId);
    }
  }
  const previousMembers = new Map<string, Set<string>>();
  if (rejectedWithoutTask.size) {
    const members = await connection.query
      .selectFrom('supportAgentSuggestions')
      .select(['value', 'ticketId'])
      .where('action', '=', 'linkTask' satisfies AgentAction)
      .where('value', 'in', [...rejectedWithoutTask])
      .execute();
    for (const member of members) {
      const groupId = str(member.value);
      const ids = previousMembers.get(groupId) ?? new Set<string>();
      ids.add(str(member.ticketId));
      previousMembers.set(groupId, ids);
    }
  }

  let written = 0;
  for (const group of groups) {
    const candidates = new Set(group.ticketIds);
    const eligible = [...candidates].filter((ticketId) => {
      if (pending.has(ticketId)) return false;
      return !(rejected.get(ticketId) ?? []).some((row) => {
        if (group.taskId) return row.taskId === group.taskId;
        const previous = previousMembers.get(row.groupId);
        return (
          row.hadNoTask &&
          previous &&
          sameOtherMembers(ticketId, candidates, previous)
        );
      });
    });
    if (!eligible.length) continue;
    const [linked, tickets] = await Promise.all([
      group.taskId
        ? connection.query
            .selectFrom('ticketTaskLinks')
            .select('ticketId')
            .where('taskId', '=', group.taskId)
            .where('ticketId', 'in', eligible)
            .execute()
        : Promise.resolve([]),
      connection.query
        .selectFrom('tickets')
        .select(['id', 'companyId'])
        .where('id', 'in', eligible)
        .execute(),
    ]);
    const skip = new Set(linked.map((row) => str(row.ticketId)));
    const members = tickets.filter((row) => !skip.has(str(row.id)));
    const companies = new Set(members.map((row) => str(row.companyId)));
    if (!members.length || (!group.taskId && companies.size < 2)) continue;
    const groupId = sortableId();
    await connection.query
      .insertInto('supportAgentGroups')
      .values({
        id: groupId,
        runId,
        theme: group.theme,
        reason: group.reason,
        taskId: group.taskId,
        confidence: group.confidence,
        createdAt: now,
      })
      .execute();
    for (const member of members) {
      const ticketId = str(member.id);
      await connection.query
        .insertInto('supportAgentSuggestions')
        .values({
          id: sortableId(),
          runId,
          ticketId,
          action: 'linkTask' satisfies AgentAction,
          value: groupId,
          reason: group.reason,
          status: 'pending' satisfies SuggestionStatus,
          createdAt: now,
        })
        .execute();
      pending.add(ticketId);
    }
    written += 1;
  }
  return written;
}

/** How often replies are sampled for review, at most, and how many colleagues' replies each time. */
export const REVIEW_EVERY_MS = 60 * 60 * 1000;
const PERSON_REPLIES_PER_PASS = 3;
const MOST_REVIEWS_PER_PASS = 10;
const REVIEW_LOOKBACK_MS = 24 * 60 * 60 * 1000;

/**
 * Queues reviews of replies customers were sent in the last day and nobody has reviewed: every reply an agent sent, and a
 * few of colleagues' each hour. Only while the agents and reviewing are on.
 */
export async function queueReviews(
  connection: DatabaseConnection,
  now: Date,
): Promise<number> {
  const setting = await readSetting(connection, 'agent');
  if (!setting.values.enabled || setting.values.review === 'off') return 0;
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
    if (limit <= 0) return [];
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
  const people = await recent(
    'person',
    Math.min(PERSON_REPLIES_PER_PASS, MOST_REVIEWS_PER_PASS - agents.length),
  );
  for (const entry of [...agents, ...people])
    await insertRun(connection, {
      capability: 'review',
      trigger: 'schedule',
      ticketId: str(entry.ticketId),
      settingVersion: setting.version,
      authorizedById: setting.updatedById,
      sourceEntryId: str(entry.id),
      now,
    });
  return agents.length + people.length;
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

/** Keeps the week's summary, and tells each company's owner when its tickets jumped. */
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
  if (!insight.spikes.length) return;
  const companies = await connection.query
    .selectFrom('companies')
    .select(['id', 'name', 'ownerId'])
    .where(
      'id',
      'in',
      insight.spikes.map((spike) => spike.companyId),
    )
    .execute();
  const week = insight.periodEnd.toISOString().slice(0, 10);
  await noticeSafely(connection, 'customerSpike', (savepoint) =>
    recordNotices(
      savepoint,
      insight.spikes.flatMap((spike) => {
        const company = companies.find(
          (row) => str(row.id) === spike.companyId,
        );
        if (!company?.ownerId) return [];
        const name = str(company.name);
        return [
          {
            key: `customerSpike:${spike.companyId}:${week}`,
            userId: str(company.ownerId),
            type: 'customerSpike' as const,
            subject: {
              type: 'company' as const,
              id: spike.companyId,
              label: name,
            },
            data: {
              company: { id: spike.companyId, name },
              tickets: spike.tickets,
              usual: spike.usual,
            },
            targetPath: `/companies/${spike.companyId}`,
            params: {
              company: name,
              tickets: spike.tickets,
              usual: spike.usual,
            },
          },
        ];
      }),
    ),
  );
}
