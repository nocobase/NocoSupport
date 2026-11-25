export const AGENT_TRIGGERS = [
  'ticketCreated',
  'customerMessage',
  'taskCompleted',
  'approvalDecided',
  'schedule',
  'person',
  // A group of tickets reporting one problem gained or lost a ticket: its description is written again.
  'groupChanged',
  // Something was added to a ticket's timeline while it was open, or before it was opened again: its summary is
  // written again on no one's word, however many have it open.
  'timelineChanged',
] as const;
export type AgentTrigger = (typeof AGENT_TRIGGERS)[number];

export const GROUPING_CONFIDENCES = ['certain', 'uncertain'] as const;
export type GroupingConfidence = (typeof GROUPING_CONFIDENCES)[number];

export function groupingConfidence(value: unknown): GroupingConfidence {
  return value === 'certain' ? value : 'uncertain';
}
