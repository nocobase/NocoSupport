import { useListData } from '#hooks/use-list-data';

import type { ListBody } from '../types.js';
import { useApprovalPermissions } from './permissions.js';
import type { ApprovalSummary, ApprovalView } from './types.js';

/**
 * The view an address naming none opens: what waits on the viewer when something does, or when they cannot start one;
 * else what they applied for. Undefined while it is worked out.
 */
export function useDefaultView(active: boolean): ApprovalView | undefined {
  const { canCreate, pending } = useApprovalPermissions();
  const waiting = useListData<ListBody<ApprovalSummary>>(
    'approvals?view=approver&status=running&countOnly=true',
    { active },
  );
  if (pending || (!waiting.data && !waiting.error)) return undefined;
  return (waiting.data?.meta.total ?? 0) > 0 || !canCreate
    ? 'approver'
    : 'mine';
}
