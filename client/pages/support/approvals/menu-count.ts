import { useApiClient } from '@nocobase/app-client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router';

import { useApprovalPermissions } from './permissions.js';

/** Read again when the approval queue changes: `client/pages/inbox/badge.tsx` watches its topic once for the sidebar. */
export const APPROVAL_COUNT_KEY = [
  'support',
  'approvals',
  'menuCount',
] as const;

// Besides the live topic, read again every minute, as the tasks' and tickets' counts are.
const REFRESH_MS = 60_000;

/**
 * The sidebar's count beside Approvals: what waits on the viewer's decision, the Assigned to me tab's own count. Only to
 * who may decide approvals; nothing while the grants load, and a count that failed shows nothing.
 */
export function useApprovalMenuBadge(): Readonly<Record<string, number>> {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const permissions = useApprovalPermissions();
  const allowed =
    !permissions.pending && permissions.views.includes('approver');
  const query = useQuery({
    queryKey: APPROVAL_COUNT_KEY,
    queryFn: ({ signal }) =>
      api.request<{ meta?: { total?: number } }>({
        path: 'approvals',
        query: { view: 'approver', status: 'pending', page: 1, pageSize: 1 },
        signal,
      }),
    enabled: allowed,
    retry: false,
    refetchInterval: REFRESH_MS,
    staleTime: 10_000,
  });

  // A decision made on a page that did not publish it still shows on the next page.
  const { pathname } = useLocation();
  const shownPathRef = useRef(pathname);
  useEffect(() => {
    if (shownPathRef.current === pathname) return;
    shownPathRef.current = pathname;
    void queryClient.invalidateQueries({ queryKey: APPROVAL_COUNT_KEY });
  }, [pathname, queryClient]);

  // An answer without its count (a proxy, an older server) reads as none rather than breaking the sidebar.
  const total = allowed && !query.error ? (query.data?.meta?.total ?? 0) : 0;
  return useMemo(() => ({ approvals: total }), [total]);
}
