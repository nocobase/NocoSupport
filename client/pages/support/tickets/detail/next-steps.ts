// A ticket's next step as the assistant panel reads it (`agentInsights.nextStep`). It is said in words at the end of
// the summary, so the panel shows nothing of it apart; its state still says when the summary is to be written.
// `actions` are only ever an earlier run's, which the next run sets aside.

export type NextStepKind =
  | 'reply'
  | 'askInfo'
  | 'note'
  | 'followTask'
  | 'newTask'
  | 'approval'
  | 'resolve'
  | 'wait';

/** One action of the latest next step still waiting (`agentInsights.nextStep.actions`). */
export interface NextStepAction {
  readonly suggestionId: string;
  readonly kind: NextStepKind;
  readonly reason: string;
  readonly text?: string;
  readonly title?: string;
  readonly task?: { readonly id: string; readonly number: number };
  readonly item?: string;
  readonly amount?: number;
}

export interface NextStepView {
  readonly state: 'off' | 'none' | 'needed' | 'pending' | 'ready' | 'failed';
  readonly at: string | null;
  /** The run it came from, what started it, and whether entries came after what it read: absent from an older server. */
  readonly runId?: string | null;
  readonly trigger?: string | null;
  readonly authorizedBy?: { readonly id: string; readonly name: string } | null;
  readonly stale?: boolean;
  readonly actions: readonly NextStepAction[];
}
