import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
  useNavigationCounts,
  useRefreshNavigationCounts,
} from '../../inbox/navigation-counts.js';

const FORM_ON_KEY = ['support', 'formRequests', 'channel'] as const;

/**
 * Requests waiting for a person, as the list's first view shows them: the sidebar's count beside the web form's
 * requests (`useNavigationCounts`). Unknown for people who may not read the list, while it loads, or on failure.
 */
export function useFormRequestsTotal(): number | undefined {
  return useNavigationCounts().formRequests;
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
  return useRefreshNavigationCounts(['formRequests']);
}
