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
/** How an approval reads: its status, or that its applicant withdrew it and may change it, which the plugin keeps as `returned`. */
export type ApprovalStatusKey = ApprovalState | 'withdrawnToRevise';
export const approvalStatusKey = (approval: {
  readonly status: ApprovalState;
  readonly withdrawnToRevise: boolean;
}): ApprovalStatusKey =>
  approval.withdrawnToRevise ? 'withdrawnToRevise' : approval.status;
