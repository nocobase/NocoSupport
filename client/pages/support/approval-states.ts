/** The statuses of an approvals plugin document (`@nocobase/app-plugin-approvals`). */
export const APPROVAL_STATES = [
  'draft',
  'running',
  'returned',
  'approved',
  'rejected',
  'withdrawn',
  'terminated',
] as const;
export type ApprovalState = (typeof APPROVAL_STATES)[number];
