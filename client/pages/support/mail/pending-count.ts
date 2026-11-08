import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { useIntakeChanged } from '../live.js';

const PENDING_MAIL_COUNT_KEY = ['support', 'pendingMail', 'count'] as const;

// Mail arrives on the mailbox's own schedule, checked every minute, so the count follows at the same pace.
const REFRESH_MS = 60_000;

/**
 * The sidebar's count beside Pending mail: what the list shows, mail waiting for a person or a retry. Nothing for
 * people who may not read the list, while the grants load, or when the count failed.
 */
export function usePendingMailBadge(): Readonly<Record<string, number>> {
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
  const total = access.can && !query.error ? (query.data?.meta.total ?? 0) : 0;
  return useMemo(() => ({ pendingMail: total }), [total]);
}

/** Reads the count again, as when mail on the list was claimed, ignored or retried. */
export function useRefreshPendingMailCount(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: PENDING_MAIL_COUNT_KEY });
  }, [queryClient]);
}
