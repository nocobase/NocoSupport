import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
  useNavigationCounts,
  useRefreshNavigationCounts,
} from '../../inbox/navigation-counts.js';

const MAILBOXES_ON_KEY = ['support', 'pendingMail', 'mailboxesOn'] as const;

/**
 * Mail waiting for a person or a retry, the sidebar's count beside Pending mail (`useNavigationCounts`); unknown for
 * people who may not read the list, while it loads, or on failure.
 */
export function usePendingMailTotal(): number | undefined {
  return useNavigationCounts().pendingMail;
}

/**
 * Whether a support mailbox receives, for the sidebar, which shows Mail only while one does or mail waits
 * (`ChannelGroupsMenu`). Unknown for people who may not read pending mail, while it loads, or on failure.
 */
export function useMailChannelOn(): boolean | undefined {
  const api = useApiClient();
  const access = useCan({
    resource: { type: 'resource', id: 'support.pendingMail' },
    action: 'read',
  });
  const query = useQuery({
    queryKey: MAILBOXES_ON_KEY,
    queryFn: () =>
      api.request<{ data: readonly { readonly enabled?: boolean }[] }>({
        path: 'pendingMail/mailboxes',
      }),
    enabled: access.can,
    retry: false,
    staleTime: 30_000,
  });
  const rows: unknown = query.data?.data;
  // An answer without its list (a proxy, an older server) leaves the entry as the routes made it.
  return access.can && !query.error && Array.isArray(rows)
    ? (rows as readonly { readonly enabled?: boolean }[]).some(
        (row) => row.enabled === true,
      )
    : undefined;
}

/** Reads again whether a mailbox receives, as on leaving the settings where one was added or turned off. */
export function useRefreshMailChannelOn(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: MAILBOXES_ON_KEY });
  }, [queryClient]);
}

/** Reads the count again, as when mail on the list was claimed, ignored or retried. */
export function useRefreshPendingMailCount(): () => void {
  return useRefreshNavigationCounts(['pendingMail']);
}
