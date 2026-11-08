import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router';
import { useTicketsChanged } from '../live.js';

const TICKET_COUNTS_KEY = ['support', 'tickets', 'menuCounts'] as const;

// Tickets have no live topic yet, so the counts are read every minute, on focus and on moving to another page.
const REFRESH_MS = 60_000;

/**
 * Each counted entry's route name (`client/lib/navigation-transform.ts` names All tickets' views) and the query its
 * list sends, so a count is what the list shows unfiltered: the work still to be done.
 */
const VIEW_COUNTS: readonly {
  readonly name: string;
  readonly query: Readonly<Record<string, string>>;
}[] = [
  {
    name: 'tickets-unassigned',
    query: { view: 'unassigned', status: 'unfinished' },
  },
  { name: 'tickets-awaitingReply', query: { view: 'awaitingReply' } },
  { name: 'tickets-breached', query: { view: 'breached' } },
  { name: 'tickets-warning', query: { view: 'warning' } },
];

type Total = { readonly meta: { readonly total: number } };

/**
 * The sidebar's counts beside My tickets (my unfinished tickets) and All tickets' views of work. Each shows only to who
 * may open its page; nothing while the grants load, and a count that failed shows nothing.
 */
export function useTicketMenuBadges(): Readonly<Record<string, number>> {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const mine = useCan({
    resource: { type: 'page', id: 'support.myTickets' },
    action: 'access',
  });
  const all = useCan({
    resource: { type: 'page', id: 'support.tickets' },
    action: 'access',
  });
  // Read again at once when tickets change, besides the minute.
  useTicketsChanged(() => {
    void queryClient.invalidateQueries({ queryKey: TICKET_COUNTS_KEY });
  }, mine.can || all.can);
  const query = useQuery({
    queryKey: [...TICKET_COUNTS_KEY, mine.can, all.can],
    queryFn: async ({ signal }) => {
      const wanted = [
        ...(mine.can ? [{ name: 'myTickets', query: { view: 'mine' } }] : []),
        ...(all.can ? VIEW_COUNTS : []),
      ];
      const results = await Promise.allSettled(
        wanted.map(({ query: params }) =>
          api.request<Total>({
            path: 'tickets',
            query: { ...params, page: 1, pageSize: 1 },
            signal,
          }),
        ),
      );
      const counts: Record<string, number> = {};
      results.forEach((result, index) => {
        if (result.status === 'fulfilled')
          counts[wanted[index].name] = result.value.meta.total;
      });
      return counts;
    },
    enabled: mine.can || all.can,
    retry: false,
    refetchInterval: REFRESH_MS,
    staleTime: 10_000,
  });

  const { pathname } = useLocation();
  const shownPathRef = useRef(pathname);
  useEffect(() => {
    if (shownPathRef.current === pathname) return;
    shownPathRef.current = pathname;
    void queryClient.invalidateQueries({ queryKey: TICKET_COUNTS_KEY });
  }, [pathname, queryClient]);

  const data = mine.can || all.can ? query.data : undefined;
  return useMemo(() => data ?? {}, [data]);
}
