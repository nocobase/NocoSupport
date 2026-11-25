import type { Named } from '../../types.js';

/** What started an agent's output, as the server says it: the trigger and whose word it ran on. */
export interface AgentSourceValue {
  readonly trigger?: string | null;
  readonly authorizedBy?: Named | null;
  /** An old run without a recorded trigger: the reason is a guess from its kind. */
  readonly inferred?: boolean;
}

/** Where the process opens over the ticket: the queued run, or the ticket assistant's answer. */
export type AgentProcessTarget =
  | { readonly runId: string; readonly executionId?: undefined }
  | { readonly executionId: string; readonly runId?: undefined };

const AUTOMATIC = [
  'ticketCreated',
  'customerMessage',
  'taskCompleted',
  'groupChanged',
  'timelineChanged',
  'approvalDecided',
  'schedule',
] as const;

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** Who or what started it, in words; null when nothing is known. */
export function agentSourceText(
  source: AgentSourceValue,
  t: Translate,
): string | null {
  const { trigger, authorizedBy } = source;
  const text =
    trigger === 'person'
      ? authorizedBy?.name
        ? t('agentSource.person', { name: authorizedBy.name })
        : t('agentSource.personNoName')
      : AUTOMATIC.some((known) => known === trigger)
        ? t(`agentSource.${trigger}`)
        : null;
  return text && source.inferred
    ? `${text} ${t('agentSource.inferred')}`
    : text;
}

/** The process drawer's path under the ticket's route. */
export function agentProcessPath(target: AgentProcessTarget): string {
  return target.executionId
    ? `agent-executions/${encodeURIComponent(target.executionId)}`
    : `agent-runs/${encodeURIComponent(target.runId!)}`;
}
