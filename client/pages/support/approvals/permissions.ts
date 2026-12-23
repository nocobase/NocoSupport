import { useApprovalApi } from '@nocobase/app-plugin-approvals/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useQuery } from '@tanstack/react-query';

import {
  APPROVAL_VIEWS,
  type ApprovalView,
  SUPPORT_APPROVAL_KEY,
} from './types.js';

/**
 * What the viewer may do with approvals, as the approvals plugin has it: anyone may see what waits on them and what
 * they applied for; All needs its documents' `view`; a new one, the package's own list of who may start it (its roles)
 * and submissions being open. `pending` while either loads.
 */
export function useApprovalPermissions(): {
  readonly views: readonly ApprovalView[];
  readonly canCreate: boolean;
  readonly canView: boolean;
  readonly pending: boolean;
} {
  const api = useApprovalApi();
  const view = useCan({
    resource: { type: 'resource', id: 'approvalFlows.documents' },
    action: 'view',
  });
  const startable = useQuery({
    queryKey: ['support', 'approvals', 'startable'],
    queryFn: () => api.startable(),
    staleTime: 60_000,
    retry: false,
  });
  return {
    views: APPROVAL_VIEWS.filter((name) => name !== 'all' || view.can),
    canCreate:
      startable.data?.some((flow) => flow.key === SUPPORT_APPROVAL_KEY) ??
      false,
    canView: view.can,
    pending: view.isPending || startable.isPending,
  };
}
