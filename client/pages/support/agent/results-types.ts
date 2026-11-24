/** `GET /supportAgentStats`: how people have answered what was proposed, per action. */
export interface ActionStats {
  readonly action:
    | 'addTag'
    | 'setPriority'
    | 'draftReply'
    | 'customerReply'
    | 'followUpReply'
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

/** The capabilities with a page of their own, where their figures are listed one by one (`/agent-settings/results/…`). */
export const RESULT_CAPABILITIES = ['similar', 'triage'] as const;
export type ResultCapability = (typeof RESULT_CAPABILITIES)[number];

/** The page an action's figure is taken apart on, for those that have one. */
export const RESULT_PAGES: Readonly<
  Partial<Record<ActionStats['action'], ResultCapability>>
> = {
  addTag: 'triage',
  setPriority: 'triage',
  linkTask: 'similar',
};

/** The actions each of those pages is about, in the order the capability's card lists them. */
export const RESULT_ACTIONS: Readonly<
  Record<ResultCapability, readonly ActionStats['action'][]>
> = {
  triage: ['addTag', 'setPriority'],
  similar: ['linkTask'],
};

/** How far a run got, in the order it moves through them: what a capability's runs are narrowed by. */
export const RUN_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'skipped',
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
