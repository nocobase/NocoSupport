import { useCan } from '@nocobase/app-plugin-authorization/client';

import { APPROVAL_VIEWS, type ApprovalView } from './types.js';

const RESOURCE = { type: 'composite', id: 'support.approvals' } as const;

/**
 * The approvals actions the viewer holds, and the list views they open (design §2.4): Assigned to me with `decide`, Requested by me
 * with `create`, All with `view`. `pending` while the grants load.
 */
export function useApprovalPermissions(): {
  readonly views: readonly ApprovalView[];
  readonly canCreate: boolean;
  readonly canView: boolean;
  /** Any approvals action: what the ticket page's Approvals card needs (the server's rule). */
  readonly any: boolean;
  readonly pending: boolean;
} {
  const view = useCan({ resource: RESOURCE, action: 'view' });
  const create = useCan({ resource: RESOURCE, action: 'create' });
  const decide = useCan({ resource: RESOURCE, action: 'decide' });
  const remove = useCan({ resource: RESOURCE, action: 'delete' });
  const allowed: Record<ApprovalView, boolean> = {
    approver: decide.can,
    mine: create.can,
    all: view.can,
  };
  return {
    views: APPROVAL_VIEWS.filter((name) => allowed[name]),
    canCreate: create.can,
    canView: view.can,
    any: view.can || create.can || decide.can || remove.can,
    pending:
      view.isPending ||
      create.isPending ||
      decide.isPending ||
      remove.isPending,
  };
}
