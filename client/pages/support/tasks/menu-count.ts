import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router';

import { useTasksChanged } from '../live.js';

const TASK_COUNT_KEY = ['support', 'tasks', 'menuCount'] as const;

// Besides the live topic, read again every minute, as the tickets' counts are.
const REFRESH_MS = 60_000;

/**
 * The sidebar's count beside Tasks: the Mine tab's own query, the viewer's tasks still to do. Only to who may open the
 * page; nothing while the grants load, and a count that failed shows nothing.
 */
export function useTaskMenuBadge(): Readonly<Record<string, number>> {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const access = useCan({
    resource: { type: 'page', id: 'support.tasks' },
    action: 'access',
  });
  useTasksChanged(() => {
    void queryClient.invalidateQueries({ queryKey: TASK_COUNT_KEY });
  }, access.can);
  const query = useQuery({
    queryKey: TASK_COUNT_KEY,
    queryFn: ({ signal }) =>
      api.request<{ meta?: { total?: number } }>({
        path: 'tasks',
        query: { view: 'mine', page: 1, pageSize: 1 },
        signal,
      }),
    enabled: access.can,
    retry: false,
    refetchInterval: REFRESH_MS,
    staleTime: 10_000,
  });

  // A task done or reassigned on a page that did not publish it still shows on the next page.
  const { pathname } = useLocation();
  const shownPathRef = useRef(pathname);
  useEffect(() => {
    if (shownPathRef.current === pathname) return;
    shownPathRef.current = pathname;
    void queryClient.invalidateQueries({ queryKey: TASK_COUNT_KEY });
  }, [pathname, queryClient]);

  // An answer without its count (a proxy, an older server) reads as none rather than breaking the sidebar.
  const total = access.can && !query.error ? (query.data?.meta?.total ?? 0) : 0;
  return useMemo(() => ({ tasks: total }), [total]);
}
