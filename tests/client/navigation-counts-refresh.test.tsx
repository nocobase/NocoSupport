import { act, cleanup, render, screen } from '@testing-library/react';
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  useNavigationCounts,
  useNavigationCountsLive,
} from '../../client/pages/inbox/navigation-counts.js';

/**
 * How the sidebar's counts are read again over time: a live change reads only what it touches, every count is read
 * again each minute however often changes come, and an answer asked for earlier never replaces one asked for later.
 * The server is a table of counts; each request answers with the counts as they were when it was asked, at once or
 * when the test lets it (a slow network).
 */

type Pending = {
  readonly names: readonly string[];
  readonly answer: Record<string, number>;
  readonly release: () => void;
};

const server = vi.hoisted(() => ({
  counts: {} as Record<string, number>,
  slow: false,
  requests: [] as Pending[],
  waiting: [] as Pending[],
  onTasks: undefined as undefined | (() => void),
}));

const api = vi.hoisted(() => ({
  request: (options: { path: string; query: { names: string } }) => {
    const names = options.query.names.split(',');
    // The counts as they are now, when asked, not when answered.
    const answer = Object.fromEntries(
      names.map((name) => [name, server.counts[name] ?? 0]),
    );
    return new Promise<{ data: Record<string, number> }>((resolve) => {
      const pending: Pending = {
        names,
        answer,
        release: () => {
          server.waiting.splice(server.waiting.indexOf(pending), 1);
          resolve({ data: answer });
        },
      };
      server.requests.push(pending);
      server.waiting.push(pending);
      if (!server.slow) pending.release();
    });
  },
}));

vi.mock('@nocobase/app-client', async (original) => ({
  ...(await original<typeof import('@nocobase/app-client')>()),
  useApiClient: () => api,
  useRealtimeTopic: () => undefined,
}));
vi.mock('@nocobase/app-plugin-authorization/client', async (original) => ({
  ...(await original<
    typeof import('@nocobase/app-plugin-authorization/client')
  >()),
  useCan: () => ({ can: true, isPending: false }),
}));
vi.mock('../../client/pages/support/approvals/permissions.js', () => ({
  useApprovalPermissions: () => ({ views: ['approver'], pending: false }),
}));
vi.mock('#hooks/use-data-changes', () => ({ useDataChange: () => undefined }));
vi.mock('../../client/pages/support/live.js', () => ({
  useTicketsChanged: () => undefined,
  useIntakeChanged: () => undefined,
  useApprovalsChanged: () => undefined,
  // A task changing, as the live topic announces it once settled.
  useTasksChanged: (onChange: () => void) => {
    server.onTasks = onChange;
  },
}));

const ALL = [
  'myTickets',
  'tickets-unassigned',
  'tickets-awaitingReply',
  'tickets-breached',
  'tickets-warning',
  'tasks',
  'approvals',
  'pendingMail',
  'formRequests',
  'knowledgeGaps',
];

/** Every number shown for Tasks, in order, to tell a number going back. */
let shownTasks: number[] = [];

function Sidebar(): ReactElement {
  const counts = useNavigationCounts();
  useNavigationCountsLive();
  if (counts.tasks !== undefined && shownTasks.at(-1) !== counts.tasks)
    shownTasks.push(counts.tasks);
  return (
    <ul>
      <li>Tasks · {counts.tasks ?? '–'}</li>
      <li>Knowledge gaps · {counts.knowledgeGaps ?? '–'}</li>
    </ul>
  );
}

let queryClient: QueryClient;

async function renderSidebar(): Promise<void> {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await pass(0);
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const fullReads = () =>
  server.requests.filter((request) => request.names.length === ALL.length);
const partialReads = () =>
  server.requests.filter((request) => request.names.length < ALL.length);
async function changeTasks(to: number): Promise<void> {
  server.counts.tasks = to;
  await act(async () => server.onTasks?.());
}
async function releaseOldest(): Promise<void> {
  await act(async () => server.waiting[0]!.release());
  await pass(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  server.counts = { tasks: 1, knowledgeGaps: 1 };
  server.slow = false;
  server.requests = [];
  server.waiting = [];
  shownTasks = [];
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.useRealTimers();
});

describe('the sidebar counts read again over time', () => {
  it('reads only the tasks’ count when a task changes', async () => {
    await renderSidebar();
    expect(fullReads()).toHaveLength(1);
    await changeTasks(4);
    await pass(100);
    expect(partialReads().map((request) => request.names)).toEqual([['tasks']]);
    expect(screen.getByText('Tasks · 4')).toBeVisible();
    expect(fullReads()).toHaveLength(1);
  });

  it('still reads every count each minute while tasks change every half minute', async () => {
    await renderSidebar();
    // Nothing announces a knowledge gap: only the minute's read shows it.
    server.counts.knowledgeGaps = 6;
    for (let half = 1; half <= 6; half++) {
      await changeTasks(10 + half);
      await pass(30_000);
    }
    // The minute's read starts with the reads gathered in the moment after it.
    await pass(100);
    // The first read, then one a minute for three minutes, none put off by the tasks' reads.
    expect(fullReads()).toHaveLength(4);
    expect(partialReads().every((read) => read.names.join() === 'tasks')).toBe(
      true,
    );
    expect(screen.getByText('Knowledge gaps · 6')).toBeVisible();
    expect(screen.getByText('Tasks · 16')).toBeVisible();
  });

  it('on a slow network, reads one at a time and never shows a number going back', async () => {
    await renderSidebar();
    server.slow = true;
    await changeTasks(2);
    await pass(100);
    await changeTasks(3);
    await pass(100);
    await changeTasks(4);
    await pass(100);
    // The first is still under way; the later two wait and are read together once it ends.
    expect(server.waiting).toHaveLength(1);
    await releaseOldest();
    expect(screen.getByText('Tasks · 2')).toBeVisible();
    expect(server.waiting).toHaveLength(1);
    await releaseOldest();
    expect(screen.getByText('Tasks · 4')).toBeVisible();
    expect(partialReads()).toHaveLength(2);
    expect(shownTasks).toEqual([1, 2, 4]);
  });

  it('keeps the newer number when the minute’s read and a task’s read cross', async () => {
    await renderSidebar();
    server.slow = true;
    // The minute's read is asked while Tasks is 5 and answers slowly.
    server.counts.tasks = 5;
    await pass(60_100);
    expect(fullReads()).toHaveLength(2);
    // A task changes meanwhile: its read waits for the minute's, asked before it.
    await changeTasks(7);
    await pass(100);
    expect(server.waiting).toHaveLength(1);
    await releaseOldest();
    expect(screen.getByText('Tasks · 5')).toBeVisible();
    await releaseOldest();
    expect(screen.getByText('Tasks · 7')).toBeVisible();

    // The other way round: a task’s read under way when the minute comes, which reads after it.
    await changeTasks(8);
    await pass(100);
    server.counts.tasks = 9;
    await pass(60_100);
    expect(server.waiting).toHaveLength(1);
    await releaseOldest();
    expect(screen.getByText('Tasks · 8')).toBeVisible();
    await releaseOldest();
    expect(screen.getByText('Tasks · 9')).toBeVisible();
    expect(shownTasks).toEqual([1, 5, 7, 8, 9]);
  });

  it('keeps a whole read that lands while a task’s older read is still under way', async () => {
    await renderSidebar();
    server.slow = true;
    await changeTasks(2);
    await pass(100);
    // The page reads everything again on its own (the window regaining focus), asked after the task’s read.
    server.counts.tasks = 3;
    void queryClient.refetchQueries();
    await pass(0);
    const whole = server.waiting.at(-1)!;
    await act(async () => whole.release());
    await pass(0);
    expect(screen.getByText('Tasks · 3')).toBeVisible();
    await releaseOldest();
    expect(screen.getByText('Tasks · 3')).toBeVisible();
    expect(shownTasks).toEqual([1, 3]);
  });

  it('reads the tasks’ count once more when a task changes after the whole read on reconnecting was asked', async () => {
    await renderSidebar();
    server.slow = true;
    // Counts no longer fresh, then back online: the library reads everything again, asked while Tasks is 1, and answers slowly.
    await pass(11_000);
    act(() => onlineManager.setOnline(false));
    act(() => onlineManager.setOnline(true));
    await pass(0);
    expect(fullReads()).toHaveLength(2);
    // A task changes meanwhile: the read under way was asked before it.
    await changeTasks(2);
    await pass(100);
    expect(server.waiting).toHaveLength(1);
    await releaseOldest();
    expect(screen.getByText('Tasks · 1')).toBeVisible();
    expect(partialReads().map((read) => read.names)).toEqual([['tasks']]);
    await releaseOldest();
    expect(screen.getByText('Tasks · 2')).toBeVisible();
    expect(fullReads()).toHaveLength(2);
    expect(partialReads()).toHaveLength(1);
    expect(shownTasks).toEqual([1, 2]);
  });
});
