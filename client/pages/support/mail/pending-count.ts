import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { useIntakeChanged } from '../live.js';

const PENDING_MAIL_COUNT_KEY = ['support', 'pendingMail', 'count'] as const;
const MAILBOXES_ON_KEY = ['support', 'pendingMail', 'mailboxesOn'] as const;

// Mail arrives on the mailbox's own schedule, checked every minute, so the count follows at the same pace.
const REFRESH_MS = 60_000;

/**
 * The sidebar's count beside Pending mail: what the list shows, mail waiting for a person or a retry. Nothing for
 * people who may not read the list, while the grants load, or when the count failed.
 */
export function usePendingMailBadge(): Readonly<Record<string, number>> {
  const total = usePendingMailTotal() ?? 0;
  return useMemo(() => ({ pendingMail: total }), [total]);
}

/** Mail waiting for a person or a retry; unknown for people who may not read the list, while it loads, or on failure. */
export function usePendingMailTotal(): number | undefined {
  const api = useApiClient();
  const access = useCan({
    resource: { type: 'settings', id: 'support.pendingMail' },
    action: 'read',
  });
  const query = useQuery({
    queryKey: PENDING_MAIL_COUNT_KEY,
    queryFn: () =>
      api.request<{ meta: { total: number } }>({
        path: 'pendingMail',
        query: { page: 1, pageSize: 1 },
      }),
    enabled: access.can,
    retry: false,
    refetchInterval: REFRESH_MS,
    staleTime: 30_000,
  });
  // Read again at once when mail comes in or is dealt with, besides the minute.
  const queryClient = useQueryClient();
  useIntakeChanged(
    'mail',
    () => {
      void queryClient.invalidateQueries({ queryKey: PENDING_MAIL_COUNT_KEY });
    },
    access.can,
  );
  return access.can && !query.error ? query.data?.meta.total : undefined;
}

/**
 * Whether a support mailbox receives, for the sidebar, which shows Mail only while one does or mail waits
 * (`ChannelGroupsMenu`). Unknown for people who may not read pending mail, while it loads, or on failure.
 */
export function useMailChannelOn(): boolean | undefined {
  const api = useApiClient();
  const access = useCan({
    resource: { type: 'settings', id: 'support.pendingMail' },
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
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: PENDING_MAIL_COUNT_KEY });
  }, [queryClient]);
}
