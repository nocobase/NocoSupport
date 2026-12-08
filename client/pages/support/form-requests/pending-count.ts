import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { useIntakeChanged } from '../live.js';

const FORM_REQUESTS_COUNT_KEY = ['support', 'formRequests', 'count'] as const;
const FORM_ON_KEY = ['support', 'formRequests', 'channel'] as const;

/**
 * The sidebar's count beside the web form's requests: those waiting for a person, as the list's first view shows them.
 * Nothing for people who may not read the list, while the grants load, or when the count failed. A request coming in,
 * or dealt with, here or elsewhere, reads it again at once.
 */
export function useFormRequestsBadge(): Readonly<Record<string, number>> {
  const total = useFormRequestsTotal() ?? 0;
  return useMemo(() => ({ formRequests: total }), [total]);
}

/** Requests waiting for a person; unknown for people who may not read the list, while it loads, or on failure. */
export function useFormRequestsTotal(): number | undefined {
  const api = useApiClient();
  const access = useCan({
    resource: { type: 'settings', id: 'support.formRequests' },
    action: 'read',
  });
  const query = useQuery({
    queryKey: FORM_REQUESTS_COUNT_KEY,
    queryFn: () =>
      api.request<{ meta?: { total?: number } }>({
        path: 'formRequests',
        query: { view: 'pending', page: 1, pageSize: 1 },
      }),
    enabled: access.can,
    retry: false,
    staleTime: 30_000,
  });
  const queryClient = useQueryClient();
  useIntakeChanged(
    'forms',
    () => {
      void queryClient.invalidateQueries({
        queryKey: FORM_REQUESTS_COUNT_KEY,
      });
    },
    access.can,
  );
  // An answer without its count (a proxy, an older server) reads as none rather than breaking the sidebar.
  return access.can && !query.error && query.data
    ? (query.data.meta?.total ?? 0)
    : undefined;
}

/**
 * Whether the web form is on, for the sidebar, which shows Forms only while it is or a request waits
 * (`ChannelGroupsMenu`). Unknown for people who may not read the requests, while it loads, or on failure.
 */
export function useFormChannelOn(): boolean | undefined {
  const api = useApiClient();
  const access = useCan({
    resource: { type: 'settings', id: 'support.formRequests' },
    action: 'read',
  });
  const query = useQuery({
    queryKey: FORM_ON_KEY,
    queryFn: () =>
      api.request<{ data?: { enabled?: unknown } }>({
        path: 'formRequests/channel',
      }),
    enabled: access.can,
    retry: false,
    staleTime: 30_000,
  });
  const enabled = query.data?.data?.enabled;
  // An answer without it (a proxy, an older server) leaves the entry as the routes made it.
  return access.can && !query.error && typeof enabled === 'boolean'
    ? enabled
    : undefined;
}

/** Reads again whether the web form is on, as on leaving the settings where it was turned on or off. */
export function useRefreshFormChannelOn(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: FORM_ON_KEY });
  }, [queryClient]);
}

/** Reads the count again, as when a request on the list was made a ticket or set aside. */
export function useRefreshFormRequestsCount(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: FORM_REQUESTS_COUNT_KEY });
  }, [queryClient]);
}
