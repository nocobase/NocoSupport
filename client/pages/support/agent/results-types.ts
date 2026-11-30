/** `GET /supportAgentStats`: how people have answered what was proposed, per action. */
export interface ActionStats {
  readonly action:
    | 'addTag'
    | 'setPriority'
    | 'draftReply'
    | 'customerReply'
    | 'linkTask'
    | 'maybeSame'
    | 'requestApproval'
    | 'nextStep';
  readonly pending: number;
  readonly accepted: number;
  readonly edited: number;
  readonly rejected: number;
  readonly expired: number;
  readonly sent: number;
  /**
   * For the customer agent's replies, the drafts decided that its words would have kept for a person even when sending
   * (not grounded, or asking again): not in `accepted`, `edited` or `rejected`.
   */
  readonly held?: number;
  /**
   * For the customer agent's replies, those it sent itself that were counted against it, by what turned them; they
   * are not in `rejected`, which is the drafts a person set aside.
   */
  readonly direct?: {
    readonly flagged: number;
    readonly poorReview: number;
    readonly handedOver: number;
  };
}

/** What triage sets on a ticket without asking: judged by how much of it stays, not by who accepted it. */
const SET_DIRECTLY: ReadonlySet<string> = new Set(['addTag', 'setPriority']);

/**
 * An action's figure at its shortest, for a capability's card: of how many, and how many held. What triage set
 * itself is counted by what a person left alone (`sent`, less what was taken back); anything else by what people
 * decided of it, the ones accepted as they were being those that held. Waiting and overtaken ones are in neither.
 */
export function acceptanceOf(row: ActionStats): {
  readonly total: number;
  readonly held: number;
} {
  const decided = row.accepted + row.edited + row.rejected;
  if (!SET_DIRECTLY.has(row.action))
    return { total: decided, held: row.accepted };
  const total = decided + row.sent;
  return { total, held: total - row.rejected };
}

/**
 * The page of Agent settings each capability's card opens (`/agent-settings/results/…`): every card has one, listing
 * the capability's runs, and where people answer its work its figures over them. The look for the same problem keeps
 * the name its page had before every card had one.
 */
export const RESULT_PAGE_OF = {
  triage: 'triage',
  grouping: 'similar',
  investigation: 'investigation',
  nextStep: 'nextStep',
  draft: 'draft',
  translate: 'translate',
  customerAgent: 'customerAgent',
  review: 'review',
  insights: 'insights',
} as const;

export const RESULT_CAPABILITIES = Object.values(RESULT_PAGE_OF);
export type ResultCapability = (typeof RESULT_CAPABILITIES)[number];

/**
 * The runs each page lists, by what the server calls them: a card can be more than one kind of run, as a group's
 * description written again is the look for the same problem's, and translating a reply or an acknowledgement the
 * translation's. A summary is what the ticket's summary was before it said the next step too.
 */
export const RESULT_RUNS: Readonly<
  Record<ResultCapability, readonly string[]>
> = {
  triage: ['triage'],
  similar: ['grouping', 'groupBrief'],
  investigation: ['investigation'],
  nextStep: ['nextStep', 'summary'],
  // With the advice on filling what a draft could not answer.
  draft: ['draft', 'gapAdvice'],
  translate: ['translate', 'translateReply', 'translateAck'],
  customerAgent: ['reply'],
  review: ['review'],
  insights: ['insight'],
};

/** The skill each kind of run follows, by its shipped name: what a page of more than one kind names a run by. */
export const RUN_SKILL: Readonly<Record<string, string>> = {
  triage: 'ticket-triage',
  grouping: 'ticket-grouping',
  groupBrief: 'group-brief',
  investigation: 'ticket-investigation',
  nextStep: 'ticket-brief',
  summary: 'ticket-summary',
  draft: 'reply-draft',
  gapAdvice: 'knowledge-gap-advice',
  translate: 'message-translation',
  translateReply: 'reply-translation',
  translateAck: 'message-translation',
  reply: 'customer-reply',
  review: 'reply-review',
  insight: 'weekly-insight',
};

/** The figures each page heads its runs with, in the order the capability's card counts them: none where people answer nothing of it. */
export const RESULT_ACTIONS: Readonly<
  Record<ResultCapability, readonly ActionStats['action'][]>
> = {
  triage: ['addTag', 'setPriority'],
  similar: ['linkTask'],
  investigation: [],
  nextStep: [],
  draft: ['draftReply'],
  translate: [],
  customerAgent: ['customerReply'],
  review: [],
  insights: [],
};

/** The pages whose runs a person can take something back of (what triage set, a ticket a look grouped): they narrow by it. */
export const CHANGEABLE: ReadonlySet<ResultCapability> = new Set([
  'triage',
  'similar',
]);

/** How far a run got, in the order it moves through them: what a capability's runs are narrowed by. */
export const RUN_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'skipped',
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
