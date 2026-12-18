import { useApiClient, useRealtimeTopic } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import {
  type QueryClient,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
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
 * under that list's own permissions. A live event reads again only the counts it touches; all are read again on moving
 * to another page once no longer fresh, and every minute.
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

/** The counts a change to tickets can move. */
const TICKET_COUNTS = ['myTickets', ...TICKET_VIEWS] as const;

// Events that come together (a change announced on two topics, several tickets moved at once) read their counts in
// one request.
const BATCH_MS = 50;

type CountsAnswer = { data?: Record<string, number> };
type Request = (options: {
  path: string;
  query: Record<string, string>;
}) => Promise<CountsAnswer>;

/** Counts waiting to be read again, by query client, with the timer that reads them. */
const pendingByClient = new WeakMap<
  QueryClient,
  { names: Set<string>; timer: ReturnType<typeof setTimeout> }
>();

/**
 * Reads again only `names` of the counts each sidebar holds, and keeps the others as they were: a task changing reads
 * the tasks' count, not the tickets'. A count the answer leaves out (no longer readable, or failed) is dropped, as a
 * full read would. Their time read stays the full read's, so moving to another page still reads all once it is old.
 */
function refreshCounts(
  queryClient: QueryClient,
  request: Request,
  names: readonly string[],
): void {
  const pending = pendingByClient.get(queryClient);
  if (pending) {
    for (const name of names) pending.names.add(name);
    return;
  }
  const batch = {
    names: new Set(names),
    timer: setTimeout(() => {
      pendingByClient.delete(queryClient);
      void readAgain(queryClient, request, batch.names);
    }, BATCH_MS),
  };
  pendingByClient.set(queryClient, batch);
}

async function readAgain(
  queryClient: QueryClient,
  request: Request,
  changed: ReadonlySet<string>,
): Promise<void> {
  // Each sidebar's query is keyed by the counts it shows; only those it shows are read.
  const queries = queryClient
    .getQueryCache()
    .findAll({ queryKey: NAVIGATION_COUNTS_KEY })
    .filter((query) => query.state.data !== undefined);
  const shownOf = (key: readonly unknown[]) => {
    const shown = key[NAVIGATION_COUNTS_KEY.length];
    return typeof shown === 'string'
      ? shown.split(',').filter((name) => changed.has(name))
      : [];
  };
  const asked = [
    ...new Set(queries.flatMap((query) => shownOf(query.queryKey))),
  ];
  if (!asked.length) return;
  let fresh: Record<string, number>;
  try {
    fresh =
      (
        await request({
          path: 'supportNavigationCounts',
          query: { names: asked.join(',') },
        })
      ).data ?? {};
  } catch {
    void queryClient.invalidateQueries({ queryKey: NAVIGATION_COUNTS_KEY });
    return;
  }
  for (const query of queries) {
    const own = shownOf(query.queryKey);
    if (!own.length) continue;
    queryClient.setQueryData<CountsAnswer>(
      query.queryKey,
      (old) => {
        const data = { ...old?.data };
        for (const name of own) {
          if (name in fresh) data[name] = fresh[name]!;
          else delete data[name];
        }
        return { ...old, data };
      },
      { updatedAt: query.state.dataUpdatedAt },
    );
  }
}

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

/**
 * Reads again the counts named, keeping the others, as when an item on a counted list was dealt with on its page.
 * `names` is read once, when first called.
 */
export function useRefreshNavigationCounts(
  names: readonly string[],
): () => void {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const namesRef = useRef(names);
  return useCallback(() => {
    refreshCounts(
      queryClient,
      (options) => api.request<CountsAnswer>(options),
      namesRef.current,
    );
  }, [api, queryClient]);
}

/**
 * Mounted once above the staff shell: reads the counts again when tickets, tasks, intake, knowledge gaps or the
 * approval queue change, and on moving to another page when they were read more than FRESH_MS ago, so a change made
 * on a page that did not announce it shows on the next one.
 */
export function useNavigationCountsLive(): void {
  // Each event reads again only the counts it can move.
  const refreshTickets = useRefreshNavigationCounts(TICKET_COUNTS);
  const refreshTasks = useRefreshNavigationCounts(['tasks']);
  const refreshMail = useRefreshNavigationCounts(['pendingMail']);
  const refreshForms = useRefreshNavigationCounts(['formRequests']);
  const refreshGaps = useRefreshNavigationCounts(['knowledgeGaps']);
  const refreshApprovals = useRefreshNavigationCounts(['approvals']);
  // Each topic watched only by who may see what it counts, as the server tells no one else on it.
  const names = useCountNames() ?? [];
  useTicketsChanged(
    refreshTickets,
    names.some((name) => name === 'myTickets' || name.startsWith('tickets-')),
  );
  useTasksChanged(refreshTasks, names.includes('tasks'));
  useIntakeChanged('mail', refreshMail, names.includes('pendingMail'));
  useIntakeChanged('forms', refreshForms, names.includes('formRequests'));
  useDataChange(['knowledgeGaps'], refreshGaps);
  useRealtimeTopic(SUPPORT_INBOX_TOPIC, refreshApprovals);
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
