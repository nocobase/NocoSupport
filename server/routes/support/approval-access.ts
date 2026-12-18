import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import type { ApiError } from '@nocobase/app-server/router';
import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';

import { APPROVALS_RESOURCE } from '../../support/resources.js';
import { authorizeAction, notFound, readsEverything } from './shared.js';
import { denied } from './ticket-access.js';

export type ApprovalAction = 'view' | 'create' | 'decide' | 'delete';

/** The caller's policy on `approvals` for one business action, or undefined when it is denied. */
export async function approvalPolicy(
  authz: AuthorizationContext,
  action: ApprovalAction,
): Promise<RepositoryPolicy | undefined> {
  const result = await authorizeAction(
    authz,
    { resource: APPROVALS_RESOURCE, action },
    ['approvals'],
  );
  return result.policies?.approvals;
}

/** Whether `action` reaches this approval under the caller's grants and their data scope. */
export async function reachesApproval(
  database: DatabaseManager,
  authz: AuthorizationContext,
  action: ApprovalAction,
  approvalId: string,
): Promise<boolean> {
  const policy = await approvalPolicy(authz, action);
  if (!policy) return false;
  return database
    .repository('approvals')
    .withPolicy(policy)
    .exists({ filter: { id: approvalId } });
}

/** Whether `policy` reaches an approval the caller has just read: no query when the policy reaches every approval. */
export async function reachesApprovalWith(
  database: DatabaseManager,
  policy: RepositoryPolicy | undefined,
  approvalId: string,
): Promise<boolean> {
  if (!policy) return false;
  if (readsEverything(policy)) return true;
  return database
    .repository('approvals')
    .withPolicy(policy)
    .exists({ filter: { id: approvalId } });
}

export const approvalNotFound = (id: string): ApiError =>
  notFound('APPROVAL_NOT_FOUND', `Approval ${id} was not found.`);

export const approvalDenied = (): ApiError =>
  denied(
    'APPROVAL_ACTION_DENIED',
    'This is for the applicant, or for the approver it is assigned to.',
  );

/** Any approvals action admits the routes a participant reads: their own and assigned approvals. */
export const ANY_APPROVAL_ACTION = (['view', 'create', 'decide'] as const).map(
  (action) => ({ resource: APPROVALS_RESOURCE, action }),
);

/** Whether the caller holds any approvals action at all. */
export async function takesPartInApprovals(
  authz: AuthorizationContext,
): Promise<boolean> {
  for (const action of ['view', 'create', 'decide'] as const)
    if (await approvalPolicy(authz, action)) return true;
  return false;
}

/**
 * The approval when the caller may open it: within their `view` scope, or as its applicant or approver while they
 * hold any approvals action. Undefined otherwise, so the route answers 404 alike for "missing" and "not yours".
 */
export async function openableApproval(
  database: DatabaseManager,
  authz: AuthorizationContext,
  userId: string,
  approvalId: string,
): Promise<Record<string, unknown> | undefined> {
  const row = await database
    .repository('approvals')
    .findOne({ filter: { id: approvalId } });
  if (!row) return undefined;
  if (row.applicantId === userId || row.approverId === userId)
    return (await takesPartInApprovals(authz)) ? row : undefined;
  return (await reachesApprovalWith(
    database,
    await approvalPolicy(authz, 'view'),
    approvalId,
  ))
    ? row
    : undefined;
}

/**
 * How many approvals the ticket has, for its card's title: every approval of the ticket, as the card lists them,
 * for a caller who holds any approvals action; null otherwise.
 */
export async function ticketApprovalCount(
  database: DatabaseManager,
  authz: AuthorizationContext,
  ticketId: string,
): Promise<number | null> {
  if (!(await takesPartInApprovals(authz))) return null;
  return database.repository('approvals').count({ filter: { ticketId } });
}
