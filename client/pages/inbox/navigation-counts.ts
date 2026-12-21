import { useApiClient, useRealtimeTopic } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import {
  type Query,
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
type CountsQuery = Query<CountsAnswer>;

/**
 * The reads waiting, by query client: the counts a change touched, and whether all are due again (every minute, or on
 * moving to another page). One read runs at a time; what arrives meanwhile is read together once it ends, so an answer
 * never lands after one asked for later and puts back a number already replaced.
 */
type Queue = {
  names: Set<string>;
  all: boolean;
  request?: Request;
  scheduled: boolean;
  running: boolean;
};
const queues = new WeakMap<QueryClient, Queue>();

function enqueue(
  queryClient: QueryClient,
  wanted: { names?: readonly string[]; all?: boolean; request?: Request },
): void {
  let queue = queues.get(queryClient);
  if (!queue) {
    queue = { names: new Set(), all: false, scheduled: false, running: false };
    queues.set(queryClient, queue);
  }
  for (const name of wanted.names ?? []) queue.names.add(name);
  if (wanted.all) queue.all = true;
  if (wanted.request) queue.request = wanted.request;
  if (queue.scheduled || queue.running) return;
  queue.scheduled = true;
  const waiting = queue;
  setTimeout(() => {
    waiting.scheduled = false;
    void drain(queryClient, waiting);
  }, BATCH_MS);
}

async function drain(queryClient: QueryClient, queue: Queue): Promise<void> {
  queue.running = true;
  try {
    while (queue.all || queue.names.size) {
      const all = queue.all;
      const names = new Set(queue.names);
      queue.all = false;
      queue.names.clear();
      // A full read already under way (the library's on reconnecting or regaining focus, or the first) was asked
      // before these changes, so it answers none of them: it is waited for first and only reads asked from here on
      // count as answering them.
      await settleReads(queryClient);
      const readBefore = new Map(
        countsQueries(queryClient).map((query) => [
          query,
          query.state.dataUpdatedAt,
        ]),
      );
      if (all) await readAllDue(queryClient);
      // A count read whole since the changes needs no second read.
      if (names.size && queue.request)
        await readAgain(queryClient, queue.request, names, (query) =>
          readBefore.has(query)
            ? readBefore.get(query) !== query.state.dataUpdatedAt
            : false,
        );
    }
  } finally {
    queue.running = false;
  }
}

function countsQueries(queryClient: QueryClient): CountsQuery[] {
  return queryClient
    .getQueryCache()
    .findAll({ queryKey: NAVIGATION_COUNTS_KEY }) as unknown as CountsQuery[];
}

/** Waits for the counts' reads under way, without asking again. */
function settleReads(queryClient: QueryClient): Promise<void> {
  return queryClient.refetchQueries(
    {
      queryKey: NAVIGATION_COUNTS_KEY,
      predicate: (query) => query.state.fetchStatus === 'fetching',
    },
    { cancelRefetch: false },
  );
}

/** Reads again, whole, every sidebar's counts read more than FRESH_MS ago; a read already under way is joined. */
function readAllDue(queryClient: QueryClient): Promise<void> {
  return queryClient.refetchQueries(
    {
      queryKey: NAVIGATION_COUNTS_KEY,
      type: 'active',
      predicate: (query) => query.isStaleByTime(FRESH_MS),
    },
    { cancelRefetch: false },
  );
}

/**
 * Reads again only `changed` of the counts each sidebar holds, and keeps the others as they were: a task changing reads
 * the tasks' count, not the tickets'. A count the answer leaves out (no longer readable, or failed) is dropped, as a
 * full read would. Their time read stays the full read's, so moving to another page and the minute's read still read
 * all once it is old; that time also tells a full read that landed meanwhile, which is newer and is kept.
 */
async function readAgain(
  queryClient: QueryClient,
  request: Request,
  changed: ReadonlySet<string>,
  answered: (query: CountsQuery) => boolean,
): Promise<void> {
  const shownOf = (key: readonly unknown[]) => {
    const shown = key[NAVIGATION_COUNTS_KEY.length];
    return typeof shown === 'string'
      ? shown.split(',').filter((name) => changed.has(name))
      : [];
  };
  // Each sidebar's query is keyed by the counts it shows; only those it shows are read.
  const shownQueries = () =>
    countsQueries(queryClient).filter(
      (query) =>
        query.state.data !== undefined &&
        !answered(query) &&
        shownOf(query.queryKey).length > 0,
    );
  // A full read the library started since is waited for: asked before this read, its answer is older and must not land
  // after it.
  await settleReads(queryClient);
  const queries = shownQueries();
  const asked = [
    ...new Set(queries.flatMap((query) => shownOf(query.queryKey))),
  ];
  if (!asked.length) return;
  const readAt = new Map(
    queries.map((query) => [query, query.state.dataUpdatedAt]),
  );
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
    await queryClient.invalidateQueries(
      { queryKey: NAVIGATION_COUNTS_KEY },
      { cancelRefetch: false },
    );
    return;
  }
  for (const query of queries) {
    // Read whole since this was asked: that answer is newer.
    if (query.state.dataUpdatedAt !== readAt.get(query)) continue;
    const own = shownOf(query.queryKey);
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
    resource: { type: 'resource', id: 'support.pendingMail' },
    action: 'read',
  });
  const forms = useCan({
    resource: { type: 'resource', id: 'support.formRequests' },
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
    // Not `refetchInterval`: the library restarts it whenever a count is written, so changes coming more often than
    // the interval (tasks moving all day) would keep the others from ever being read. useNavigationCountsLive reads
    // every minute instead.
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
    enqueue(queryClient, {
      names: namesRef.current,
      request: (options) => api.request<CountsAnswer>(options),
    });
  }, [api, queryClient]);
}

/**
 * Mounted once above the staff shell: reads the counts again when tickets, tasks, intake, knowledge gaps or the
 * approval queue change, on moving to another page when they were read more than FRESH_MS ago, so a change made on a
 * page that did not announce it shows on the next one, and every minute.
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
    enqueue(queryClient, { all: true });
  }, [pathname, queryClient]);
  // Every minute on its own clock, whatever the live events read meanwhile; skipped while the page is hidden, as the
  // library's own interval would be, since returning to it reads them again.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden')
        enqueue(queryClient, { all: true });
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [queryClient]);
}
