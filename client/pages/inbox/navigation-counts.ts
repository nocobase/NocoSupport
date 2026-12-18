import { useApiClient, useRealtimeTopic } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

import { useDataChange } from '#hooks/use-data-changes';

import { useApprovalPermissions } from '../support/approvals/permissions.js';
import {
  useIntakeChanged,
  useTasksChanged,
  useTicketsChanged,
} from '../support/live.js';

/**
 * Every count the staff sidebar shows, read in one request (`GET /supportNavigationCounts`), each its list's total
 * under that list's own permissions. Read again on the events below, on moving to another page and every minute.
 */
export const NAVIGATION_COUNTS_KEY = ['support', 'navigationCounts'] as const;

// Besides the live topics, read again every minute: an agent noting a knowledge gap and mail fetched on the mailbox's
// schedule announce nothing.
const REFRESH_MS = 60_000;

// How long counts just read stay current when the viewer moves to another page: a redirect (Home to My tickets to its
// first ticket) moves several times in a row and would otherwise read them once for each.
const FRESH_MS = 10_000;

/** The realtime topic the server tells an approver on when an approval enters or leaves their queue. */
const SUPPORT_INBOX_TOPIC = 'support:inbox';

const TICKET_VIEWS = [
  'tickets-unassigned',
  'tickets-awaitingReply',
  'tickets-breached',
  'tickets-warning',
] as const;

/**
 * The counts the viewer may see, by the grant of the page or list each counts, as each entry shows only to who may
 * open it; null while the grants load.
 */
function useCountNames(): readonly string[] | null {
  const mine = useCan({
    resource: { type: 'page', id: 'support.myTickets' },
    action: 'access',
  });
  const all = useCan({
    resource: { type: 'page', id: 'support.tickets' },
    action: 'access',
  });
  const tasks = useCan({
    resource: { type: 'page', id: 'support.tasks' },
    action: 'access',
  });
  const approvals = useApprovalPermissions();
  const mail = useCan({
    resource: { type: 'settings', id: 'support.pendingMail' },
    action: 'read',
  });
  const forms = useCan({
    resource: { type: 'settings', id: 'support.formRequests' },
    action: 'read',
  });
  const knowledge = useCan({
    resource: { type: 'kb', id: 'kb.knowledge' },
    action: 'read.all',
  });
  if (
    [mine, all, tasks, mail, forms, knowledge].some(
      (grant) => grant.isPending,
    ) ||
    approvals.pending
  )
    return null;
  return [
    ...(mine.can ? ['myTickets'] : []),
    ...(all.can ? TICKET_VIEWS : []),
    ...(tasks.can ? ['tasks'] : []),
    ...(approvals.views.includes('approver') ? ['approvals'] : []),
    ...(mail.can ? ['pendingMail'] : []),
    ...(forms.can ? ['formRequests'] : []),
    ...(knowledge.can ? ['knowledgeGaps'] : []),
  ];
}

/**
 * The sidebar's counts by entry name; a count the viewer may not see, still loading or that failed is absent, as the
 * sidebar then shows nothing for it.
 */
export function useNavigationCounts(): Readonly<Record<string, number>> {
  const api = useApiClient();
  const names = useCountNames();
  const query = useQuery({
    queryKey: [...NAVIGATION_COUNTS_KEY, names?.join(',') ?? ''],
    queryFn: ({ signal }) =>
      api.request<{ data?: Record<string, number> }>({
        path: 'supportNavigationCounts',
        query: { names: names!.join(',') },
        signal,
      }),
    enabled: Boolean(names?.length),
    retry: false,
    refetchInterval: REFRESH_MS,
    staleTime: FRESH_MS,
  });
  return (names?.length && !query.error && query.data?.data) || NONE;
}

const NONE: Readonly<Record<string, number>> = Object.freeze({});

/** Reads the counts again, as when an item on a counted list was dealt with on its page. */
export function useRefreshNavigationCounts(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: NAVIGATION_COUNTS_KEY });
  }, [queryClient]);
}

/**
 * Mounted once above the staff shell: reads the counts again when tickets, tasks, intake, knowledge gaps or the
 * approval queue change, and on moving to another page when they were read more than FRESH_MS ago, so a change made
 * on a page that did not announce it shows on the next one.
 */
export function useNavigationCountsLive(): void {
  const refresh = useRefreshNavigationCounts();
  // Each topic watched only by who may see what it counts, as the server tells no one else on it.
  const names = useCountNames() ?? [];
  useTicketsChanged(
    refresh,
    names.some((name) => name === 'myTickets' || name.startsWith('tickets-')),
  );
  useTasksChanged(refresh, names.includes('tasks'));
  useIntakeChanged('mail', refresh, names.includes('pendingMail'));
  useIntakeChanged('forms', refresh, names.includes('formRequests'));
  useDataChange(['knowledgeGaps'], refresh);
  useRealtimeTopic(SUPPORT_INBOX_TOPIC, refresh);
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const shownPathRef = useRef(pathname);
  useEffect(() => {
    if (shownPathRef.current === pathname) return;
    shownPathRef.current = pathname;
    // Only counts older than FRESH_MS: the live events above still read them again at once.
    void queryClient.refetchQueries({
      queryKey: NAVIGATION_COUNTS_KEY,
      stale: true,
    });
  }, [pathname, queryClient]);
}
