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

/** The actions each of those pages is about, in the order the acceptance table lists them. */
export const RESULT_ACTIONS: Readonly<
  Record<ResultCapability, readonly ActionStats['action'][]>
> = {
  triage: ['addTag', 'setPriority'],
  similar: ['linkTask'],
};
