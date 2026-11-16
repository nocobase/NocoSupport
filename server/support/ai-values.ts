export const PROBLEM_TYPES = [
  'incident',
  'bug',
  'featureRequest',
  'question',
] as const;
export const AGENT_TRIGGERS = [
  'ticketCreated',
  'customerMessage',
  'taskCompleted',
  'approvalDecided',
  'schedule',
  'person',
] as const;
export type AgentTrigger = (typeof AGENT_TRIGGERS)[number];
