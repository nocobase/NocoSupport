export const AGENT_TRIGGERS = [
  'ticketCreated',
  'customerMessage',
  'taskCompleted',
  'approvalDecided',
  'schedule',
  'person',
  // A group of tickets reporting one problem gained or lost a ticket: its description is written again.
  'groupChanged',
] as const;
export type AgentTrigger = (typeof AGENT_TRIGGERS)[number];

export const GROUPING_CONFIDENCES = ['certain', 'uncertain'] as const;
export type GroupingConfidence = (typeof GROUPING_CONFIDENCES)[number];

export function groupingConfidence(value: unknown): GroupingConfidence {
  return value === 'certain' ? value : 'uncertain';
}
