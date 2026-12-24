import {
  realtimeClientToken,
  type ToastOptions,
  toasterToken,
} from '@nocobase/app-client';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import type { ApiCall } from '@nocobase/app-testing/client';
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { Editor } from '@tiptap/core';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Outlet, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { RouteTreeProvider } from '../../client/routing/route-context.js';
import TaskPage from '../../client/pages/support/tasks/detail/index.js';
import {
  dueText,
  dueValueOf,
  isDateOnlyDue,
  readDue,
} from '../../client/pages/support/tasks/due.js';
import { DueInput } from '../../client/pages/support/tasks/due-input.js';
import TasksPage from '../../client/pages/support/tasks/index.js';
import TaskListPage from '../../client/pages/support/tasks/list.js';
import LegacyMyTasksRedirect from '../../client/pages/support/tasks/my-tasks-legacy.js';
import LinkTicketPage from '../../client/pages/support/tasks/link-ticket.js';
import LinkTaskPage from '../../client/pages/support/tasks/link-task.js';
import NewTaskPage from '../../client/pages/support/tasks/new.js';
import { TicketTasksCard } from '../../client/pages/support/tasks/ticket-card.js';
import { activitySentences } from '../../client/pages/support/tickets/detail/timeline-data.js';
import {
  agent,
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';
import { hintOf } from '../helpers/hint.js';

// The comment box is rich text: ProseMirror measures its caret to scroll to it, which jsdom's ranges cannot.
const ranges = Range.prototype as Partial<
  Pick<Range, 'getClientRects' | 'getBoundingClientRect'>
>;
ranges.getClientRects ??= () =>
  Object.assign([], { item: () => null }) as unknown as DOMRectList;
ranges.getBoundingClientRect ??= () =>
  ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  }) as DOMRect;

// The tasks pages against the server contract (server/routes/support/task-schemas.ts), as client/routes.ts declares
// them: Mine / All as tabs, the create dialog and the task page over a view; the ticket page's Tasks card.

const summary = {
  id: 'k-1',
  number: 1001,
  title: 'Call the customer back',
  status: 'todo',
  ownerId: agent.id,
  owner: agent,
  dueAt: '2020-01-01T10:00:00.000Z',
  overdue: true,
  ticketCount: 2,
  tickets: [
    { id: 't-1', number: 1024, title: 'Console shows a blank page' },
    { id: 't-2', number: 1025, title: 'Export fails' },
  ],
  completedAt: null,
  createdAt: '2026-10-29T08:00:00.000Z',
  updatedAt: '2026-10-29T09:00:00.000Z',
};
const transition = (name: string, to: string) => ({
  name,
  title: name,
  to: [to],
  allowed: true,
  blockers: [],
});
const detail = {
  ...summary,
  description: 'Ask about the **export** role.',
  createdById: agent.id,
  createdBy: agent,
  statusChangedAt: '2026-10-29T08:00:00.000Z',
  version: 2,
  tickets: [
    {
      id: 't-1',
      number: 1024,
      title: 'Console shows a blank page',
      status: 'open',
      substatus: null,
      ownerId: agent.id,
      updatedAt: '2026-10-30T08:00:00.000Z',
      company: {
        id: 'c-1',
        name: 'Acme Robotics',
        shortName: 'Acme',
        logo: null,
      },
    },
  ],
  available: [transition('complete', 'done')],
  can: { handle: true, delete: true },
};
const entries = {
  data: [
    {
      id: 'e-1',
      taskId: 'k-1',
      at: '2026-10-29T08:00:00.000Z',
      type: 'activity',
      actorType: 'person',
      actorId: agent.id,
      actor: agent,
      content: null,
      action: 'ticketLinked',
      changes: [{ field: 'ticketId', from: null, to: 't-1' }],
    },
  ],
  meta: {
    hasMore: false,
    cursor: null,
    refs: {
      users: { [agent.id]: { name: agent.name } },
      tickets: { 't-1': { id: 't-1', number: 1024, title: 'Console' } },
    },
  },
};
const handler: Grants = {
  'page:support.tasks': ['access'],
  'resource:support.tasks': ['view', 'create', 'handle', 'delete'],
};

let listAnswer: (call: ApiCall) => unknown;
let detailAnswer: () => unknown;
let refreshAnswer: (() => unknown) | undefined;
let createTask: (call: ApiCall) => unknown;
/** The platforms a new task can follow an issue on; none unless a test connects one. */
let externalPlatforms: unknown[] = [];
/** Where a new issue can go on a platform other than GitHub, by platform. */
let externalContainers: Record<string, unknown[]> = {};
let fire: (call: ApiCall) => unknown;
let ticketTasks: (call?: ApiCall) => unknown;
/** Linking a task to t-1 from its card or its new-task dialog. */
let linkToTicket: (call: ApiCall) => unknown = () => apiError(500);
let entriesAnswer: () => unknown;
let postNote: (call: ApiCall) => unknown;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'tasks') return listAnswer(call);
  if (call.method === 'POST' && call.path === 'tasks') return createTask(call);
  if (call.method === 'GET' && call.path === 'taskExternalPlatforms')
    return { data: externalPlatforms };
  if (call.method === 'GET' && call.path === 'taskExternalContainers')
    return { data: externalContainers[String(call.query?.platform)] ?? [] };
  if (call.method === 'GET' && call.path === 'tasks/k-1') return detailAnswer();
  // Opening a task on another platform reads its issue again; as it was, unless a test says otherwise.
  if (call.method === 'POST' && call.path === 'tasks/k-1/externalRefresh')
    return (refreshAnswer ?? detailAnswer)();
  if (call.method === 'DELETE' && call.path === 'tasks/k-1') return null;
  if (call.method === 'GET' && call.path === 'tasks/k-1/entries')
    return entriesAnswer();
  if (call.method === 'POST' && call.path === 'tasks/k-1/entries')
    return postNote(call);
  if (call.method === 'GET' && call.path === 'taskOptions')
    return {
      data: [
        { ...summary, id: 'k-2', number: 2002, title: 'Second task' },
        { ...summary, id: 'k-3', number: 2003, title: 'Third task' },
      ],
      meta: { total: 2 },
    };
  if (call.method === 'GET' && call.path === 'taskTicketOptions')
    return {
      data: [
        {
          id: 't-1',
          number: 21,
          title: 'First',
          status: 'pending',
          company: null,
          substatus: {
            id: 's-1',
            key: 'waitingCustomer',
            name: null,
            status: 'paused',
            needsPausedUntil: false,
          },
        },
        {
          id: 't-2',
          number: 22,
          title: 'Second',
          status: 'pending',
          company: null,
        },
      ],
    };
  if (call.method === 'GET' && call.path === 'supportAssignees')
    return { data: [agent] };
  if (call.method === 'GET' && call.path === 'tickets/t-1/tasks')
    return ticketTasks(call);
  if (call.method === 'PUT' && /^tickets\/t-\d+\/tasks\//u.test(call.path))
    return linkToTicket(call);
  if (call.method === 'POST' && call.path === 'lifecycles/tasks/k-1/fire')
    return fire(call);
  if (call.method === 'PATCH' && call.path === 'tasks/k-1')
    return { data: { ...detail, ...(call.json as object), version: 3 } };
  if (call.method === 'GET' && call.path === 'lifecycles/tasks/k-1')
    return {
      data: {
        record: {},
        state: 'todo',
        version: 2,
        available: [],
        history: { transitions: [], effectRuns: [] },
      },
    };
  return apiError(404, 'NOT_HANDLED');
});

function page(rows: unknown[], total = rows.length) {
  return { data: rows, meta: { page: 1, pageSize: 20, total } };
}

// The pages a task's Back may lead to: the button checks its destination against the shell's route tree.
const taskRoutes = ['/tasks', '/tasks/:view', '/tasks/:view/:taskId'].map(
  (path) =>
    ({
      path,
      id: path,
      name: path,
      packageName: 'test',
      auth: 'required',
      authz: 'skip',
      componentLoader: () => Promise.resolve({ default: () => null }),
    }) as AppClientRegisteredRoute,
);

function Pages() {
  return (
    <RouteTreeProvider routes={taskRoutes}>
      <Routes>
        <Route path='/tasks' element={<TasksPage />}>
          <Route path=':view' element={<TaskListPage />}>
            <Route path='new' element={<NewTaskPage />} />
            <Route path=':taskId' element={<TaskPage />}>
              <Route path='link-ticket' element={<LinkTicketPage />} />
            </Route>
          </Route>
        </Route>
        <Route
          path='/card/new-task'
          element={
            <Outlet
              context={{
                reload: () => undefined,
                fromTicket: { id: 't-1', number: 18, title: 'Export' },
              }}
            />
          }
        >
          <Route index element={<NewTaskPage />} />
        </Route>
        <Route
          path='/card'
          element={
            <TicketTasksCard
              ticketId='t-1'
              canHandle
              nested={false}
              revision={0}
              focusTaskId={null}
              onFocused={() => undefined}
              onChanged={() => undefined}
            />
          }
        />
        {/* A task opened from a ticket: the ticket page hands it `nested`. */}
        <Route
          path='/from-ticket'
          element={
            <Outlet context={{ nested: true, reload: () => undefined }} />
          }
        >
          <Route path='tasks/:taskId' element={<TaskPage />} />
        </Route>
        <Route path='/card-focus' element={<FocusHarness />} />
        {/* Link existing task, over a ticket page that hands it the ticket. */}
        <Route
          path='/ticket-page'
          element={
            <Outlet
              context={{
                ticket: { id: 't-1', number: 18, title: 'Export' },
                reload: () => undefined,
                focusTask: () => undefined,
              }}
            />
          }
        >
          <Route path='link-task' element={<LinkTaskPage />} />
        </Route>
        {/* The address of My tickets' former Tasks tab, nested as client/routes.ts declares it. */}
        <Route path='/my-tickets/tasks' element={<LegacyMyTasksRedirect />}>
          <Route path=':taskId' element={<LegacyMyTasksRedirect />} />
        </Route>
        {/* A company's Tasks tab, under the record page that hands it the company. */}
        <Route
          element={
            <Outlet
              context={{
                company: { id: 'c-1', name: 'Acme Robotics' },
                reloadCompany: () => undefined,
                focusTitle: () => undefined,
              }}
            />
          }
        ></Route>
      </Routes>
    </RouteTreeProvider>
  );
}

/** The card right after a link: the new row takes focus once, then later reloads leave focus alone. */
function FocusHarness() {
  const [focusTaskId, setFocusTaskId] = useState<string | null>('k-1');
  const [revision, setRevision] = useState(0);
  return (
    <>
      <TicketTasksCard
        ticketId='t-1'
        canHandle
        nested={false}
        revision={revision}
        focusTaskId={focusTaskId}
        onFocused={() => setFocusTaskId(null)}
        onChanged={() => undefined}
      />
      <input aria-label='Reply' />
      <button
        type='button'
        // Keeps focus where it is, as the page's poll does.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setRevision((count) => count + 1)}
      >
        Reload
      </button>
    </>
  );
}

/** The `Idempotency-Key` of every write, in order, by path. */
let keys: { readonly path: string; readonly key: string | null }[] = [];
function render(route: string, grants: Grants = handler) {
  return renderSupport(<Pages />, {
    route,
    grants,
    api,
    onRequest: ({ url, method, headers }) => {
      if (method !== 'GET')
        keys.push({
          path: url.replace(/^.*\/api\//u, ''),
          key: headers.get('Idempotency-Key'),
        });
    },
  });
}

beforeEach(() => {
  api.mockClear();
  keys = [];
  entriesAnswer = () => entries;
  postNote = () => apiError(500);
  listAnswer = () => page([summary]);
  detailAnswer = () => ({ data: detail });
  refreshAnswer = undefined;
  createTask = () => apiError(500);
  externalPlatforms = [];
  externalContainers = {};
  fire = () => apiError(500);
  ticketTasks = () => ({ data: [{ ...summary, canUnlink: true }] });
});

describe('tasks list', () => {
  it('opens on 我负责的 by due time, with the overdue marker and the header action', async () => {
    await render('/tasks');

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/tasks/mine'),
    );
    expect(
      await screen.findByRole('link', { name: summary.title }),
    ).toHaveAttribute('href', '/tasks/mine/k-1');
    expect(screen.getByText(enUS.tasks.due.overdue)).toBeInTheDocument();
    expect(screen.getByText('#1024')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: enUS.tasks.new }),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'tasks',
        query: expect.objectContaining({
          view: 'mine',
          sort: 'dueAt',
          order: 'asc',
        }),
      }),
    );
  });

  it('reads the list and a ticket card again at once when tasks change, as when GitHub closes an issue', async () => {
    // Keep the realtime hooks real without a connection, and keep what each topic is told to the test.
    const watches: {
      topic: string;
      onEvent?: (event: { payload: unknown }) => void;
    }[] = [];
    const services = (app: {
      container: { resolve: (token: never) => unknown };
    }) => {
      const realtime = app.container.resolve(realtimeClientToken as never) as {
        watch: (...args: never[]) => unknown;
      };
      vi.spyOn(realtime, 'watch').mockImplementation(((
        topic: string,
        options: object,
      ) => {
        watches.push({ topic, ...options });
        return { close: vi.fn() };
      }) as never);
    };
    const reads = (path: string) =>
      api.mock.calls.filter(
        ([call]) => call.method === 'GET' && call.path === path,
      ).length;
    const tell = (ids: string[]) =>
      act(() => {
        for (const watch of watches)
          if (watch.topic === 'support:tasks')
            watch.onEvent?.({ payload: { ids } });
      });

    await renderSupport(<Pages />, {
      route: '/tasks/mine',
      grants: handler,
      api,
      services: services as never,
    });
    await screen.findByRole('link', { name: summary.title });
    await waitFor(() =>
      expect(watches.some((w) => w.topic === 'support:tasks')).toBe(true),
    );
    const listed = reads('tasks');
    await tell(['k-9']);
    await waitFor(() => expect(reads('tasks')).toBeGreaterThan(listed));
    cleanup();
    watches.length = 0;

    // A ticket's card reads again for one of its own tasks, not for another's.
    await renderSupport(<Pages />, {
      route: '/card',
      grants: handler,
      api,
      services: services as never,
    });
    await screen.findByRole('checkbox', {
      name: enUS.tickets.tasks.markDone.replace('{{title}}', summary.title),
    });
    await waitFor(() =>
      expect(watches.some((w) => w.topic === 'support:tasks')).toBe(true),
    );
    const card = () => reads('tickets/t-1/tasks');
    const before = card();
    await tell(['k-9']);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(card()).toBe(before);
    await tell(['k-1']);
    await waitFor(() => expect(card()).toBeGreaterThan(before));
  });

  it('lists a task on one line: number, title, its tickets as chips and the owner', async () => {
    listAnswer = () =>
      page([
        {
          ...summary,
          ticketCount: 3,
          tickets: [
            { id: 't-1', number: 1024, title: 'Export times out' },
            { id: 't-2', number: 1025, title: 'Login fails' },
            { id: 't-3', number: 1026, title: 'Slow search' },
          ],
        },
      ]);
    await render('/tasks/mine');
    const list = await screen.findByRole('list', { name: enUS.tasks.title });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(
      within(list).getByRole('link', { name: summary.title }),
    ).toHaveAttribute('href', '/tasks/mine/k-1');
    const row = within(list).getByRole('listitem');
    expect(row).toHaveTextContent('T-1001');
    expect(row).toHaveTextContent('#1024');
    // The ticket's chip opens the ticket among All tickets, which lists every ticket, so the list beside it has it.
    expect(within(row).getByRole('link', { name: /#1024/u })).toHaveAttribute(
      'href',
      '/tickets/everything/t-1',
    );
    // One chip, the rest counted.
    expect(row).not.toHaveTextContent('Login fails');
    expect(row).not.toHaveTextContent('Slow search');
    expect(row).toHaveTextContent('+2');
    expect(row).toHaveTextContent(summary.owner.name);
  });

  it('says how many are in each tab, and Done is the done tasks of everyone', async () => {
    listAnswer = (call) =>
      call.query?.['status'] === 'done'
        ? { data: [], meta: { page: 1, pageSize: 1, total: 4 } }
        : page([summary]);
    await render('/tasks/mine');
    const tabs = await screen.findByRole('navigation', {
      name: enUS.tasks.views.label,
    });
    const mine = within(tabs).getByRole('link', {
      name: new RegExp(enUS.tasks.views.mine),
    });
    expect(mine).toHaveAttribute('aria-current', 'page');
    const done = await within(tabs).findByRole('link', {
      name: new RegExp(`^${enUS.tasks.views.done}\\s*4$`),
    });
    expect(done).toHaveAttribute('href', '/tasks/all?status=done');
    expect(
      within(tabs).getByRole('link', {
        name: new RegExp(enUS.tasks.views.all),
      }),
    ).toHaveAttribute('href', '/tasks/all');
  });

  it('keeps the tab counts while switching tabs, so the tabs do not shift', async () => {
    listAnswer = (call) =>
      call.query?.['status'] === 'done'
        ? { data: [], meta: { page: 1, pageSize: 1, total: 4 } }
        : page([summary]);
    await render('/tasks/mine');
    const tabs = await screen.findByRole('navigation', {
      name: enUS.tasks.views.label,
    });
    const doneName = new RegExp(`^${enUS.tasks.views.done}\\s*4$`);
    await within(tabs).findByRole('link', { name: doneName });
    api.mockClear();
    await userEvent.click(
      within(tabs).getByRole('link', {
        name: new RegExp(enUS.tasks.views.all),
      }),
    );
    // The list remounts for the new tab, its tabs with it; the counts come from above it, neither cleared nor read again.
    const shown = () =>
      screen.getByRole('navigation', { name: enUS.tasks.views.label });
    expect(within(shown()).getByRole('link', { name: doneName })).toBeVisible();
    await waitFor(() =>
      expect(
        within(shown()).getByRole('link', {
          name: new RegExp(enUS.tasks.views.all),
        }),
      ).toHaveAttribute('aria-current', 'page'),
    );
    expect(
      api.mock.calls.filter(
        ([call]) =>
          call.path === 'tasks' && String(call.query?.['pageSize']) === '1',
      ),
    ).toHaveLength(0);
  });

  it('orders the list from the sort menu', async () => {
    const lastQuery = () =>
      (
        api.mock.calls
          .map(([call]) => call)
          .filter(
            (call) =>
              call.path === 'tasks' &&
              call.query?.['status'] !== 'done' &&
              String(call.query?.['pageSize']) !== '1',
          )
          .at(-1) as { query: Record<string, unknown> }
      ).query;
    await render('/tasks/mine');
    await screen.findByRole('list', { name: enUS.tasks.title });
    expect(lastQuery()).toMatchObject({ sort: 'dueAt', order: 'asc' });
    await userEvent.click(
      screen.getByRole('button', { name: enUS.tasks.sorts.label }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.tasks.sorts['updatedAt:desc'],
      }),
    );
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({ sort: 'updatedAt', order: 'desc' }),
    );
  });

  it('ticks a task off from its row, reloads the list and offers to undo it', async () => {
    fire = () => ({
      data: { record: {}, state: 'done', version: 3, available: [] },
    });
    // The testing toaster keeps no actions, so this one records what each toast offers.
    const shown: ToastOptions[] = [];
    await renderSupport(<Pages />, {
      route: '/tasks/mine',
      grants: handler,
      api,
      services: (app) => {
        app.container.instance(toasterToken, {
          show: (options: ToastOptions) => {
            shown.push(options);
            return String(shown.length);
          },
          close: () => undefined,
        });
      },
    });
    const list = await screen.findByRole('list', { name: enUS.tasks.title });
    await userEvent.click(within(list).getByRole('checkbox'));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'lifecycles/tasks/k-1/fire',
          method: 'POST',
          json: expect.objectContaining({ transition: 'complete' }),
        }),
      ),
    );
    // The task leaves the list, so the toast takes a wrong tick back.
    const undo = await waitFor(() => {
      const action = shown.find(
        (toast) => toast.action?.label === enUS.tasks.lifecycle.undo,
      )?.action;
      expect(action).toBeDefined();
      return action;
    });
    act(() => undo?.onClick());
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'lifecycles/tasks/k-1/fire',
          method: 'POST',
          json: expect.objectContaining({ transition: 'reopen' }),
        }),
      ),
    );
  });

  it('keeps the checkbox still without the handle permission', async () => {
    await render('/tasks/mine', { 'page:support.tasks': ['access'] });
    const list = await screen.findByRole('list', { name: enUS.tasks.title });
    expect(within(list).getByRole('checkbox')).toHaveAttribute('data-disabled');
  });

  it('marks a task that comes from GitHub with its mark beside the number', async () => {
    listAnswer = () =>
      page([
        {
          ...summary,
          id: 'k-5',
          number: 1005,
          title: 'Follows an issue',
          external: {
            platform: 'github',
            key: 'noco/app#12',
            kind: 'issue',
            url: 'https://github.com/noco/app/issues/12',
            syncStatus: 'synced',
            syncError: null,
            syncedAt: null,
          },
        },
        summary,
      ]);
    await render('/tasks/mine');
    const from = enUS.tasks.external.from.replace('{{name}}', 'GitHub');
    // Named by its platform, and what that means: the platform says the task's words and status.
    const named = `${from} · ${enUS.tasks.external.followsHint}`;
    const marks = await screen.findAllByRole('img', { name: named });
    expect(marks).toHaveLength(1);
    await userEvent.hover(marks[0]!);
    expect(
      await screen.findByText(enUS.tasks.external.followsHint),
    ).toBeInTheDocument();
    const ours = screen
      .getByText(summary.title)
      .closest('li, tr, [data-slot=task-row]');
    if (ours)
      expect(
        within(ours as HTMLElement).queryByRole('img', { name: named }),
      ).toBeNull();
  });

  it('adds a task from an integration in place, as New task: a GitHub link, Enter to create', async () => {
    externalPlatforms = [{ platform: 'github' }];
    const sent: unknown[] = [];
    createTask = (call) => {
      sent.push(call.json);
      return {
        data: { ...summary, id: 'k-3', number: 31, title: 'Export fails' },
      };
    };
    await render('/tasks/mine');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.tickets.tasks.fromIntegration,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /GitHub/u }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.githubFollow,
      }),
    );
    const line = await screen.findByRole('group', {
      name: enUS.tasks.form.followTitle,
    });
    // No dialog, and no description: the issue's words are the task's.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      within(line).queryByRole('textbox', {
        name: enUS.tasks.fields.description,
      }),
    ).toBeNull();
    const link = within(line).getByRole('textbox', {
      name: enUS.tasks.external.linkLabel,
    });
    expect(link).toHaveFocus();
    await userEvent.type(link, 'noco/app#60{Enter}');
    await waitFor(() =>
      expect(sent).toEqual([
        {
          externalUrl: 'noco/app#60',
          externalPlatform: 'github',
          ownerId: expect.any(String),
          dueAt: null,
        },
      ]),
    );
  });

  it('opens a new Linear issue in place with its files, in the team chosen', async () => {
    externalPlatforms = [{ platform: 'linear' }];
    const sent: unknown[] = [];
    createTask = (call) => {
      sent.push(call.json);
      return {
        data: { ...summary, id: 'k-4', number: 32, title: 'Blank page' },
      };
    };
    await render('/tasks/mine');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.tickets.tasks.fromIntegration,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Linear/u }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tasks.platforms.linear.openItem,
      }),
    );
    const line = await screen.findByRole('group', {
      name: enUS.tasks.platforms.linear.openTitle,
    });
    // No team is chosen for the person: they pick it each time.
    const team = within(line).getByRole('combobox', {
      name: enUS.tasks.platforms.linear.createLabel,
    });
    expect(team).toHaveValue('');
    await userEvent.type(team, 'ENG');
    await userEvent.click(
      within(line).getByRole('textbox', { name: enUS.tasks.fields.title }),
    );
    // Linear takes files: the description offers them, once its editor has loaded.
    expect(
      await within(line).findByRole('button', {
        name: enUS.attachments.editor.insertFile,
      }),
    ).toBeInTheDocument();
    await userEvent.type(
      within(line).getByRole('textbox', { name: enUS.tasks.fields.title }),
      'Blank page{Enter}',
    );
    await waitFor(() =>
      expect(sent).toEqual([
        expect.objectContaining({
          title: 'Blank page',
          externalRepo: 'ENG',
          externalPlatform: 'linear',
        }),
      ]),
    );
  });

  it('chooses the team by itself when the platform offers only one', async () => {
    externalPlatforms = [{ platform: 'linear' }];
    externalContainers = {
      linear: [{ fullName: 'DEMO', name: 'NocoBase Demo', private: false }],
    };
    await render('/tasks/mine');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.tickets.tasks.fromIntegration,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Linear/u }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tasks.platforms.linear.openItem,
      }),
    );
    const line = await screen.findByRole('group', {
      name: enUS.tasks.platforms.linear.openTitle,
    });
    await waitFor(() =>
      expect(
        within(line).getByRole('combobox', {
          name: enUS.tasks.platforms.linear.createLabel,
        }),
      ).toHaveValue('DEMO'),
    );
  });

  it('opens a new GitHub issue in place from the list: a title, Enter to create, in the repository chosen', async () => {
    externalPlatforms = [{ platform: 'github' }];
    const sent: unknown[] = [];
    createTask = (call) => {
      sent.push(call.json);
      return {
        data: { ...summary, id: 'k-3', number: 31, title: 'Export fails' },
      };
    };
    await render('/tasks/mine');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.tickets.tasks.fromIntegration,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /GitHub/u }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.githubOpen,
      }),
    );
    const line = await screen.findByRole('group', {
      name: enUS.tasks.form.openTitle,
    });
    const title = within(line).getByRole('textbox', {
      name: enUS.tasks.fields.title,
    });
    expect(title).toHaveFocus();
    // No repository is chosen for the person: they pick it each time.
    const repo = within(line).getByRole('combobox', {
      name: enUS.tasks.external.createLabel,
    });
    expect(repo).toHaveValue('');
    await userEvent.type(repo, 'noco/app');
    await userEvent.click(title);
    // GitHub takes no files through its API: the description offers none.
    expect(
      within(line).queryByRole('button', {
        name: enUS.attachments.editor.insertFile,
      }),
    ).not.toBeInTheDocument();
    // A file pasted there is refused, with why.
    const editor = within(line).getByRole('textbox', {
      name: enUS.tasks.fields.description,
    });
    fireEvent.paste(editor, {
      clipboardData: {
        files: [new File(['x'], 'shot.png', { type: 'image/png' })],
        items: [],
        types: ['Files'],
        getData: () => '',
      },
    });
    expect(
      await screen.findByText(enUS.tasks.form.openNoFiles),
    ).toBeInTheDocument();
    await userEvent.type(title, 'Export fails{Enter}');
    await waitFor(() =>
      expect(sent).toEqual([
        {
          title: 'Export fails',
          description: null,
          externalRepo: 'noco/app',
          externalPlatform: 'github',
          ownerId: expect.any(String),
          dueAt: null,
        },
      ]),
    );
  });

  it('keeps a rejected quick task editable and retries with the corrected title', async () => {
    const sent: unknown[] = [];
    createTask = ({ json }) => {
      sent.push(json);
      return sent.length === 1
        ? apiError(400, 'INVALID_INPUT')
        : { data: summary };
    };
    await render('/tasks/mine');
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tasks.new }),
    );
    const title = await screen.findByRole('textbox', {
      name: enUS.tasks.fields.title,
    });
    await userEvent.type(title, 'Call{Enter}');
    await screen.findByText(enUS.tasks.form.createFailed);
    expect(title).toHaveValue('Call');
    await userEvent.type(title, ' back{Enter}');
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toMatchObject({
      title: 'Call back',
      description: null,
      dueAt: null,
    });
    expect(sent[1]).not.toHaveProperty('externalPlatform');
  });

  it('creates a task in place from the head of the list, ready for the next, and Escape leaves it', async () => {
    const titleBox = () =>
      screen.getByRole('textbox', { name: enUS.tasks.fields.title });
    createTask = () => ({ data: { ...summary, id: 'k-2' } });
    await render('/tasks/mine', {
      ...handler,
      'resource:support.tickets': ['handle'],
    });
    await screen.findByRole('list', { name: enUS.tasks.title });
    await userEvent.click(screen.getByRole('button', { name: enUS.tasks.new }));
    expect(screen.getByTestId('location')).not.toHaveTextContent('/new');
    const form = screen.getByRole('group', { name: enUS.tasks.new });
    expect(titleBox()).toHaveFocus();
    // The rest of a task is here too.
    expect(
      within(form).getByRole('textbox', {
        name: enUS.tasks.fields.description,
      }),
    ).toBeInTheDocument();
    expect(
      within(form).getByLabelText(enUS.tasks.fields.owner),
    ).toBeInTheDocument();
    expect(
      within(form).getByLabelText(enUS.tasks.fields.dueAt),
    ).toBeInTheDocument();
    expect(
      within(form).getByRole('combobox', {
        name: enUS.tasks.form.linkedTicket,
      }),
    ).toBeInTheDocument();

    await userEvent.type(titleBox(), 'Call them back{Enter}');
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'tasks',
          method: 'POST',
          json: expect.objectContaining({
            title: 'Call them back',
            description: null,
            dueAt: null,
          }),
        }),
      ),
    );
    await waitFor(() => expect(titleBox()).toHaveValue(''));
    await userEvent.type(titleBox(), 'Not this{Escape}');
    expect(
      screen.queryByRole('group', { name: enUS.tasks.new }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: enUS.tasks.new }),
    ).toBeInTheDocument();
  });

  it('counts a title past its limit in the in-place form, as the full form does, and sends nothing', async () => {
    await render('/tasks/mine', handler);
    await screen.findByRole('list', { name: enUS.tasks.title });
    await userEvent.click(screen.getByRole('button', { name: enUS.tasks.new }));
    const title = screen.getByRole('textbox', {
      name: enUS.tasks.fields.title,
    });
    // 161 characters: one past the title's 160.
    await userEvent.click(title);
    await userEvent.paste('题'.repeat(161));
    expect(screen.getByText('161 / 160')).toBeInTheDocument();
    await userEvent.type(title, '{Enter}');
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ path: 'tasks', method: 'POST' }),
    );
  });

  it('leaves the in-place form on Cancel', async () => {
    await render('/tasks/mine');
    await screen.findByRole('list', { name: enUS.tasks.title });
    await userEvent.click(screen.getByRole('button', { name: enUS.tasks.new }));
    const form = screen.getByRole('group', { name: enUS.tasks.new });
    await userEvent.click(
      within(form).getByRole('button', { name: enUS.actions.cancel }),
    );
    expect(
      screen.queryByRole('group', { name: enUS.tasks.new }),
    ).not.toBeInTheDocument();
  });

  it('keeps the title typed when creating fails', async () => {
    await render('/tasks/mine');
    await screen.findByRole('list', { name: enUS.tasks.title });
    await userEvent.click(screen.getByRole('button', { name: enUS.tasks.new }));
    const input = screen.getByRole('textbox', {
      name: enUS.tasks.fields.title,
    });
    await userEvent.type(input, 'Call them back{Enter}');
    expect(
      await screen.findByText(enUS.tasks.form.createFailed),
    ).toBeInTheDocument();
    expect(input).toHaveValue('Call them back');
    const keyOf = () => keys.filter((item) => item.path === 'tasks');
    // The same title goes again as the same operation; another is a new one.
    await userEvent.type(input, '{Enter}');
    await waitFor(() => expect(keyOf()).toHaveLength(2));
    expect(keyOf()[1]?.key).toBe(keyOf()[0]?.key);
    await waitFor(() => expect(input).toHaveFocus());
    await userEvent.type(input, ' today{Enter}');
    await waitFor(() => expect(keyOf()).toHaveLength(3));
    expect(keyOf()[2]?.key).not.toBe(keyOf()[0]?.key);
  });

  it('lists only what is not done on Mine, leaving the done ones to Done', async () => {
    await render('/tasks/mine');
    await screen.findByRole('list', { name: enUS.tasks.title });
    expect(
      screen.queryByRole('button', {
        name: new RegExp(`^${enUS.tasks.status.done}`),
      }),
    ).not.toBeInTheDocument();
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.path === 'tasks' &&
          call.query?.['status'] === 'done' &&
          call.query?.['pageSize'] !== '1',
      ),
    ).toBe(false);
  });

  it('shows an issue on its row, and leaves the checkbox to GitHub', async () => {
    listAnswer = () =>
      page([
        {
          ...summary,
          external: {
            platform: 'github',
            key: 'noco/app#12',
            url: 'https://github.com/noco/app/issues/12',
            syncStatus: 'synced',
            syncError: null,
            syncedAt: '2026-11-06T00:00:00.000Z',
          },
        },
      ]);
    await render('/tasks/mine');
    const list = await screen.findByRole('list', { name: enUS.tasks.title });
    expect(within(list).getByText('noco/app#12')).toBeInTheDocument();
    expect(within(list).getByRole('checkbox')).toHaveAttribute('data-disabled');
    // It has no page here: its title opens its dialog over the list, not the issue.
    const title = within(list).getByRole('link', { name: summary.title });
    expect(title).toHaveAttribute('href', '/tasks/mine/k-1');
    expect(title).not.toHaveAttribute('target');
  });

  it('offers Edit and Copy link in an ordinary task row menu', async () => {
    const user = userEvent.setup();
    await render('/tasks/mine');
    const list = await screen.findByRole('list', { name: enUS.tasks.title });
    await user.click(
      within(list).getByRole('button', {
        name: enUS.support.actions.moreActions,
      }),
    );
    expect(
      await screen.findByRole('menuitem', { name: enUS.support.actions.edit }),
    ).toHaveAttribute('href', '/tasks/mine/k-1/edit');
    expect(
      screen.getByRole('menuitem', { name: enUS.tickets.tasks.copyLink }),
    ).toBeInTheDocument();
  });

  it('deletes a task from its row menu after asking', async () => {
    const user = userEvent.setup();
    await render('/tasks/mine');
    const list = await screen.findByRole('list', { name: enUS.tasks.title });
    await user.click(
      within(list).getByRole('button', {
        name: enUS.support.actions.moreActions,
      }),
    );
    await user.click(
      await screen.findByRole('menuitem', {
        name: enUS.support.actions.delete,
      }),
    );
    const confirm = await screen.findByRole('alertdialog');
    expect(api.mock.calls.some(([call]) => call.method === 'DELETE')).toBe(
      false,
    );
    await user.click(
      within(confirm).getByRole('button', {
        name: enUS.support.actions.delete,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({ method: 'DELETE', path: 'tasks/k-1' }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    );
  });

  it('offers no Delete in a row menu without the delete permission', async () => {
    const user = userEvent.setup();
    await render('/tasks/mine', {
      'page:support.tasks': ['access'],
      'resource:support.tasks': ['view', 'handle'],
    });
    const list = await screen.findByRole('list', { name: enUS.tasks.title });
    await user.click(
      within(list).getByRole('button', {
        name: enUS.support.actions.moreActions,
      }),
    );
    await screen.findByRole('menuitem', { name: enUS.support.actions.edit });
    expect(
      screen.queryByRole('menuitem', { name: enUS.support.actions.delete }),
    ).not.toBeInTheDocument();
  });

  it('shows a task on GitHub in a dialog over the list, not on a page', async () => {
    const issue = {
      platform: 'github',
      key: 'noco/app#12',
      kind: 'issue',
      url: 'https://github.com/noco/app/issues/12',
      syncStatus: 'synced',
      syncError: null,
      syncedAt: '2026-11-06T00:00:00.000Z',
    };
    listAnswer = () => page([{ ...summary, external: issue }]);
    detailAnswer = () => ({ data: { ...detail, external: issue } });
    // GitHub retitled it since the last scheduled read: opening it reads it again.
    refreshAnswer = () => ({
      data: { ...detail, external: issue, title: 'Retitled on GitHub' },
    });
    const user = userEvent.setup();
    await render('/tasks/mine');
    const list = await screen.findByRole('list', { name: enUS.tasks.title });
    await user.click(
      within(list).getByRole('button', {
        name: enUS.support.actions.moreActions,
      }),
    );
    await user.click(
      await screen.findByRole('menuitem', {
        name: enUS.support.actions.edit,
      }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(enUS.tasks.fields.owner),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: enUS.tasks.external.unlink }),
    ).toBeInTheDocument();
    expect(
      await within(dialog).findByText('Retitled on GitHub'),
    ).toBeInTheDocument();
    expect(
      api.mock.calls.filter(
        ([call]) => call.path === 'tasks/k-1/externalRefresh',
      ),
    ).toHaveLength(1);
    // The tickets it is linked to, as on a task's page.
    expect(
      within(dialog).getByRole('region', { name: enUS.tasks.cards.tickets }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(enUS.tasks.external.open).closest('a'),
    ).toHaveAttribute('href', issue.url);
    // Neither the page's history nor its note box: GitHub keeps the discussion.
    expect(
      within(dialog).queryByText(enUS.tasks.cards.description),
    ).not.toBeInTheDocument();
    // The list stays behind it.
    expect(within(list).getByText('noco/app#12')).toBeInTheDocument();
  });

  it('hides 全部 without task view', async () => {
    await render('/tasks/mine', {
      'page:support.tasks': ['access'],
      'resource:support.tasks': ['handle'],
    });

    expect(
      await screen.findByRole('link', { name: summary.title }),
    ).toBeInTheDocument();
    const tabs = screen.getByRole('navigation', {
      name: enUS.tasks.views.label,
    });
    expect(
      within(tabs).queryByRole('link', {
        name: new RegExp(enUS.tasks.views.all),
      }),
    ).not.toBeInTheDocument();
    expect(
      within(tabs).getByRole('link', {
        name: new RegExp(enUS.tasks.views.done),
      }),
    ).toHaveAttribute('href', '/tasks/mine?status=done');
    expect(
      screen.queryByRole('button', { name: enUS.tasks.new }),
    ).not.toBeInTheDocument();
  });

  it('puts 新建任务 only in the empty state while 全部 has no task in any status', async () => {
    listAnswer = () => page([]);
    await render('/tasks/all');

    expect(await screen.findByText(enUS.tasks.empty.title)).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: enUS.tasks.new }),
    ).toHaveLength(1);
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'tasks',
        query: expect.objectContaining({ status: 'all', pageSize: '1' }),
      }),
    );
  });

  it('says nothing is to do, and keeps the header action, while done tasks exist', async () => {
    listAnswer = (call) =>
      call.query?.status === 'all' ? page([summary]) : page([]);
    await render('/tasks/all');

    expect(
      await screen.findByText(enUS.tasks.empty.todoTitle),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: enUS.tasks.new }),
    ).toHaveLength(1);
    expect(
      screen.getByText(enUS.tasks.empty.allTodoDescription),
    ).toBeInTheDocument();
    // What was done is the Done tab's, not a filter.
    await userEvent.click(
      screen.getByRole('button', { name: enUS.tasks.empty.showDone }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/tasks/all?status=done',
      ),
    );
  });

  it('takes a filter off when its chosen value is chosen again', async () => {
    listAnswer = () => page([summary]);
    await render('/tasks/all?due=overdue');
    await screen.findByRole('link', { name: summary.title });
    await userEvent.click(
      screen.getByRole('button', {
        name: enUS.listToolbar.filtersApplied.replace('{{count}}', '1'),
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: new RegExp(`^${enUS.tasks.fields.dueAt}`, 'u'),
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.tasks.due.overdue,
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).not.toHaveTextContent('due='),
    );
    expect(api).toHaveBeenLastCalledWith(
      expect.objectContaining({
        path: 'tasks',
        query: expect.not.objectContaining({ due: expect.anything() }),
      }),
    );
  });

  it('filters by due time among what is still to do, and offers no status filter beside the tabs', async () => {
    listAnswer = () => page([summary]);
    await render('/tasks/all');
    await screen.findByRole('link', { name: summary.title });

    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    expect(
      screen.queryByRole('menuitem', { name: enUS.tasks.fields.status }),
    ).toBeNull();
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: new RegExp(`^${enUS.tasks.fields.dueAt}`, 'u'),
      }),
    );
    for (const name of [
      enUS.tasks.due.overdue,
      enUS.tasks.due.week,
      enUS.tasks.due.none,
    ])
      expect(
        await screen.findByRole('menuitemradio', { name }),
      ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('menuitemradio', { name: enUS.tasks.due.week }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'tasks',
          query: expect.objectContaining({ view: 'all', due: 'week' }),
        }),
      ),
    );

    // The menu stays open for the next filter.
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tasks.fields.integration,
      }),
    );
    expect(
      await screen.findByRole('menuitemradio', {
        name: enUS.tasks.integration.none,
      }),
    ).toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: 'Linear' }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'tasks',
          query: expect.objectContaining({ due: 'week', platform: 'linear' }),
        }),
      ),
    );
  });

  it('filters through the header menu, with no text search, and offers 清除筛选 when nothing matches', async () => {
    listAnswer = (call) => (call.query?.ownerId ? page([]) : page([summary]));
    await render('/tasks/all');
    await screen.findByRole('link', { name: summary.title });

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    const filters = screen.getByRole('button', {
      name: enUS.listToolbar.filters,
    });
    // The filters sit before the create button.
    expect(
      filters.compareDocumentPosition(
        screen.getByRole('button', { name: enUS.tasks.new }),
      ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await userEvent.click(filters);
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: new RegExp(`^${enUS.tasks.fields.dueAt}`, 'u'),
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.tasks.due.overdue,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'tasks',
          query: expect.objectContaining({ view: 'all', due: 'overdue' }),
        }),
      ),
    );

    // The owner's values come from the people list, narrowed on the server by the search box above them.
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.tasks.fields.owner }),
    );
    await userEvent.type(
      await screen.findByRole('textbox', {
        name: enUS.tasks.owner.placeholder,
      }),
      'Agent',
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'supportAssignees',
          query: expect.objectContaining({ q: 'Agent' }),
        }),
      ),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: agent.name }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'tasks',
          query: expect.objectContaining({
            due: 'overdue',
            ownerId: agent.id,
          }),
        }),
      ),
    );
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'tasks',
        query: expect.objectContaining({ q: expect.anything() }),
      }),
    );

    await userEvent.keyboard('{Escape}');
    expect(
      await screen.findByText(enUS.listFeedback.noResults),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: enUS.listFeedback.clear }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/tasks\/all$/u,
      ),
    );
  });
});

describe("My tickets' former Tasks tab", () => {
  it('goes to Tasks → Mine, keeping the query', async () => {
    await render('/my-tickets/tasks?status=all');
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/tasks\/mine\?status=all$/u,
      ),
    );
  });

  it("takes a task's address there to that task under Mine", async () => {
    await render('/my-tickets/tasks/k-1');
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/tasks\/mine\/k-1$/u,
      ),
    );
  });
});

describe('returning from a task', () => {
  it("puts focus back on the task's row once its page closes", async () => {
    await render('/tasks/mine');

    await userEvent.click(
      await screen.findByRole('link', { name: summary.title }),
    );
    expect(
      await screen.findByRole('heading', { name: summary.title }),
    ).toBeInTheDocument();
    const back = screen.getAllByRole('link', { name: 'Back' });
    await userEvent.click(back[back.length - 1]!);

    await waitFor(() =>
      expect(screen.getByRole('link', { name: summary.title })).toHaveFocus(),
    );
  });
});

describe('new task', () => {
  it('writes the task here: a title and a description, and no issue to follow', async () => {
    externalPlatforms = [{ platform: 'github' }];
    await render('/tasks/mine/new');
    const dialog = await screen.findByRole('dialog', {
      name: enUS.tasks.form.newTitle,
    });
    expect(within(dialog).getByLabelText(/Title/u)).toBeInTheDocument();
    expect(
      within(dialog).queryByLabelText(
        new RegExp(enUS.tasks.external.linkLabel, 'u'),
      ),
    ).toBeNull();
  });

  it('writes a description in the rich editor, and takes the due time as one field', async () => {
    await render('/tasks/mine/new');
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('textbox', {
        name: enUS.tasks.fields.description,
      }),
    ).toHaveAttribute('contenteditable', 'true');
    expect(within(dialog).queryByText(/Markdown/u)).toBeNull();
    // The due time is one field, its date and time in a popover.
    const due = within(dialog).getByRole('button', {
      name: enUS.tasks.fields.dueAt,
    });
    expect(due).toHaveTextContent(enUS.tasks.dueInput.datePlaceholder);
    expect(within(dialog).queryByLabelText('Time')).toBeNull();
    await userEvent.click(due);
    await userEvent.type(await screen.findByLabelText('Time'), '1030');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.tasks.dueInput.done }),
    );
    expect(due).toHaveTextContent('10:30');
  });

  it('offers no ticket to link to someone who handles none', async () => {
    await render('/tasks/mine/new');
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).queryByRole('combobox', {
        name: enUS.tasks.form.linkedTicket,
      }),
    ).toBeNull();
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ path: 'taskTicketOptions' }),
    );
  });

  it('links several tickets when created, and says which one it could not', async () => {
    let sent: { ticketIds?: string[] } | undefined;
    createTask = (call) => {
      sent = call.json as { ticketIds?: string[] };
      return apiError(403, 'TICKET_HANDLE_DENIED', {
        metadata: { ticketIds: ['t-2'] },
      });
    };
    await render('/tasks/mine/new', {
      ...handler,
      'resource:support.tickets': ['handle'],
    });
    const dialog = await screen.findByRole('dialog');
    const picker = within(dialog).getByRole('combobox', {
      name: enUS.tasks.form.linkedTicket,
    });
    await userEvent.click(picker);
    // Each ticket says how it stands.
    expect(
      await screen.findByRole('option', {
        name: new RegExp(enUS.tickets.substatus.waitingCustomer, 'u'),
      }),
    ).toHaveTextContent('#21');
    await userEvent.click(await screen.findByRole('option', { name: /#21/u }));
    await userEvent.click(await screen.findByRole('option', { name: /#22/u }));
    await userEvent.keyboard('{Escape}');
    // The number apart from the title on each chip, the whole of it on hover.
    const chips = dialog.querySelectorAll('[data-slot="combobox-chip"]');
    expect(chips).toHaveLength(2);
    expect(chips[0]?.querySelector('.tabular-nums')).toHaveTextContent('#21');
    expect(chips[0]?.getAttribute('title')).toMatch(/^#21 ./u);
    await userEvent.type(within(dialog).getByLabelText(/Title/u), 'Follow up');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    await waitFor(() => expect(sent?.ticketIds).toEqual(['t-1', 't-2']));
    expect(
      await within(dialog).findByText(
        enUS.tasks.error.ticketDeniedNamed.replace('{{number}}', '#22'),
      ),
    ).toBeInTheDocument();
  });

  it('validates on submit, wants a date for a time, and lands on the new task', async () => {
    createTask = (call) => ({
      data: {
        ...detail,
        id: 'k-1',
        title: (call.json as { title: string }).title,
      },
    });
    await render('/tasks/mine/new');

    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    expect(
      await within(dialog).findByText(enUS.tasks.form.titleRequired),
    ).toBeInTheDocument();
    const title = within(dialog).getByLabelText(/Title/u);
    expect(title).toHaveFocus();
    // Checked again as it changes after the failed submit (T3.3).
    await userEvent.type(title, 'Follow up');
    expect(
      within(dialog).queryByText(enUS.tasks.form.titleRequired),
    ).not.toBeInTheDocument();
    const due = within(dialog).getByRole('button', {
      name: enUS.tasks.fields.dueAt,
    });
    await userEvent.click(due);
    await userEvent.type(await screen.findByLabelText('Time'), '1030');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.tasks.dueInput.done }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    expect(
      await within(dialog).findByText(enUS.tasks.dueInput.dateRequired),
    ).toBeInTheDocument();
    await userEvent.click(due);
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tasks.dueInput.clear }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: enUS.tasks.dueInput.done }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/tasks/mine/k-1',
      ),
    );
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        path: 'tasks',
        json: expect.objectContaining({
          title: 'Follow up',
          ownerId: agent.id,
          dueAt: null,
        }),
      }),
    );
  });
});

describe('due time rules', () => {
  const t = (key: string) => key;
  it('reads nothing as no due time, a time alone as a missing date, a date alone as due by its end', () => {
    expect(readDue({ date: undefined, time: '' }, t)).toEqual({ iso: null });
    expect(readDue({ date: undefined, time: '10:00' }, t)).toEqual({
      errors: { date: 'tasks.dueInput.dateRequired' },
    });
    const endOfDay = new Date(2026, 9, 30, 23, 59, 59, 999).toISOString();
    expect(readDue({ date: new Date(2026, 9, 30), time: '' }, t)).toEqual({
      iso: endOfDay,
    });
    // Read back as the date alone, and shown without a time; a time picked as 23:59 stays a time.
    expect(isDateOnlyDue(endOfDay)).toBe(true);
    expect(dueValueOf(endOfDay)).toEqual({
      date: new Date(2026, 9, 30),
      time: '',
    });
    const lateTime = new Date(2026, 9, 30, 23, 59).toISOString();
    expect(isDateOnlyDue(lateTime)).toBe(false);
    expect(dueValueOf(lateTime).time).toBe('23:59');
    const format = {
      date: () => 'the date',
      dateTime: () => 'the date and time',
    };
    expect(dueText(format, endOfDay)).toBe('the date');
    expect(dueText(format, lateTime)).toBe('the date and time');
    expect(readDue({ date: new Date(2026, 9, 30), time: '18:00' }, t)).toEqual({
      iso: new Date(2026, 9, 30, 18, 0).toISOString(),
    });
  });
});

describe('due time warning', () => {
  it('warns of a past moment only for a task still to do, which alone shows as overdue', async () => {
    const value = { date: new Date(2020, 0, 1), time: '09:00' };
    const input = (done: boolean) => (
      <DueInput
        idPrefix='due'
        value={value}
        onChange={() => undefined}
        errors={{}}
        now={Date.now()}
        done={done}
      />
    );
    await renderSupport(input(false), {
      route: '/',
      grants: handler,
      api: () => ({ data: null }),
    });
    expect(screen.getByText(enUS.tasks.dueInput.past)).toBeInTheDocument();
    cleanup();
    await renderSupport(input(true), {
      route: '/',
      grants: handler,
      api: () => ({ data: null }),
    });
    expect(screen.getByLabelText(enUS.tasks.dueInput.time)).toBeInTheDocument();
    expect(screen.queryByText(enUS.tasks.dueInput.past)).toBeNull();
  });
});

describe('task page', () => {
  it('says a renamed task in one short line, the old and new titles under the pointer', async () => {
    const renamed = {
      ...entries.data[0],
      id: 'e-title',
      action: 'titleChanged',
      changes: [
        {
          field: 'title',
          from: 'Console blank',
          to: 'Console shows a blank page after the upgrade to 3.0',
        },
      ],
    };
    entriesAnswer = () => ({ ...entries, data: [renamed] });
    await render('/tasks/mine/k-1');

    const line = await screen.findByText(
      enUS.tasks.activity.titleChanged.replace('{{actor}}', agent.name),
    );
    // Neither title in the line itself.
    expect(line).not.toHaveTextContent(/Console/u);
    await userEvent.hover(line);
    expect(
      await screen.findByText(
        enUS.tickets.activity.titleTo.replace(
          '{{title}}',
          'Console shows a blank page after the upgrade to 3.0',
        ),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        enUS.tickets.activity.titleFrom.replace('{{title}}', 'Console blank'),
      ),
    ).toBeInTheDocument();
  });

  it('shows the task, its linked ticket and history, and completes it with focus on the status', async () => {
    fire = () => ({
      data: { record: {}, state: 'done', version: 3, available: [] },
    });
    await render('/tasks/mine/k-1');

    const heading = await screen.findByRole('heading', {
      name: summary.title,
    });
    // Its number above the title, as on a ticket's page; who created it is in Properties only.
    const header = heading.closest('header')!;
    expect(header).toHaveTextContent(
      enUS.tasks.numberLabel.replace('{{number}}', String(summary.number)),
    );
    expect(header).not.toHaveTextContent(/Created/u);
    expect(
      screen.getByRole('link', { name: '#1024 Console shows a blank page' }),
    ).toHaveAttribute('href', '/tickets/everything/t-1');
    // Its company by the short name, the full one on hover.
    expect(await hintOf(screen.getByText('Acme'))).toBe('Acme Robotics');
    expect(
      await screen.findByText(/Agent One linked ticket #1024/u),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('checkbox', { name: enUS.tasks.transitions.complete }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'lifecycles/tasks/k-1/fire',
          json: expect.objectContaining({
            transition: 'complete',
            expectVersion: 2,
          }),
        }),
      ),
    );
  });

  it('edits the title in place from its pencil, not a double-click, saved with Enter, and the description from Edit', async () => {
    await render('/tasks/mine/k-1');
    const heading = await screen.findByRole('heading', {
      name: summary.title,
    });
    // The pencil at the end of the title, shown under the pointer; left out of the heading's name.
    expect(
      within(heading).getByTitle(enUS.tasks.detail.editTitle),
    ).toHaveAttribute('aria-hidden', 'true');
    // A double-click only selects a word, as in any text.
    await userEvent.dblClick(within(heading).getByText(summary.title));
    expect(
      within(heading).queryByRole('textbox', { name: enUS.tasks.fields.title }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      within(heading).getByTitle(enUS.tasks.detail.editTitle),
    );
    const box = within(heading).getByRole('textbox', {
      name: enUS.tasks.fields.title,
    });
    await userEvent.clear(box);
    await userEvent.type(box, 'Call the customer today{Enter}');
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'tasks/k-1',
          json: { version: 2, title: 'Call the customer today' },
        }),
      ),
    );
    expect(
      await screen.findByRole('heading', { name: 'Call the customer today' }),
    ).toBeInTheDocument();

    // The description opens its editor in place, not a dialog; Cancel puts it back.
    const description = screen.getByRole('region', {
      name: enUS.tasks.cards.description,
    });
    await userEvent.click(
      within(description).getByRole('button', {
        name: enUS.tasks.detail.editDescription,
      }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      await within(description).findByRole('textbox', {
        name: enUS.tasks.detail.editDescription,
      }),
    ).toHaveAttribute('contenteditable', 'true');
    await userEvent.click(
      within(description).getByRole('button', { name: 'Cancel' }),
    );
    expect(
      within(description).queryByRole('textbox', {
        name: enUS.tasks.detail.editDescription,
      }),
    ).toBeNull();
  });

  it('links several tickets at once, and keeps the ones refused picked with why', async () => {
    const linked: string[] = [];
    linkToTicket = (call) => {
      linked.push(call.path);
      return call.path.startsWith('tickets/t-2/')
        ? apiError(403, 'TICKET_HANDLE_DENIED')
        : { data: summary };
    };
    await render('/tasks/mine/k-1/link-ticket');
    const dialog = await screen.findByRole('dialog');
    const picker = within(dialog).getByRole('combobox', {
      name: enUS.tasks.links.ticket,
    });
    await userEvent.click(picker);
    await userEvent.click(await screen.findByRole('option', { name: /#21/u }));
    await userEvent.click(await screen.findByRole('option', { name: /#22/u }));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.tasks.links.confirm }),
    );
    await waitFor(() =>
      expect(linked).toEqual([
        'tickets/t-1/tasks/k-1',
        'tickets/t-2/tasks/k-1',
      ]),
    );
    // The one refused stays, with why; the one linked is gone from the picker.
    expect(
      await within(dialog).findByText(
        new RegExp(`#22.*${enUS.tasks.error.ticketDenied}`, 'u'),
      ),
    ).toBeInTheDocument();
  });

  it('links several existing tasks to a ticket at once, and keeps the ones refused picked with why', async () => {
    const linked: string[] = [];
    linkToTicket = (call) => {
      linked.push(call.path);
      return call.path.endsWith('/k-3')
        ? apiError(403, 'TICKET_HANDLE_DENIED')
        : { data: { ...summary, id: 'k-2', number: 2002 } };
    };
    await render('/ticket-page/link-task');
    const dialog = await screen.findByRole('dialog');
    const picker = within(dialog).getByRole('combobox', {
      name: enUS.tickets.tasks.task,
    });
    await userEvent.click(picker);
    await userEvent.click(
      await screen.findByRole('option', { name: /Second task/u }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: /Third task/u }),
    );
    await userEvent.keyboard('{Escape}');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.tasks.links.confirm }),
    );
    await waitFor(() =>
      expect(linked).toEqual([
        'tickets/t-1/tasks/k-2',
        'tickets/t-1/tasks/k-3',
      ]),
    );
    // The one refused stays picked, with why.
    expect(
      await within(dialog).findByText(
        new RegExp(`T-2003.*${enUS.tasks.error.ticketDenied}`, 'u'),
      ),
    ).toBeInTheDocument();
  });

  it('ticks the task off from the round mark before its title, as a list row does', async () => {
    fire = () => ({
      data: { record: {}, state: 'done', version: 3, available: [] },
    });
    await render('/tasks/mine/k-1');
    const heading = await screen.findByRole('heading', {
      name: summary.title,
    });
    const mark = within(heading.closest('header')!).getByRole('checkbox', {
      name: enUS.tickets.tasks.markDone.replace('{{title}}', summary.title),
    });
    expect(mark).not.toBeChecked();
    // Under the pointer it says what a press does.
    await userEvent.hover(mark);
    expect(
      await screen.findByText(enUS.tickets.tasks.completeHint),
    ).toBeInTheDocument();
    await userEvent.click(mark);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'lifecycles/tasks/k-1/fire',
          json: expect.objectContaining({ transition: 'complete' }),
        }),
      ),
    );
  });

  it('shows the mark alone, with nothing to tick, to someone who cannot handle it', async () => {
    detailAnswer = () => ({
      data: { ...detail, can: { handle: false, delete: false } },
    });
    await render('/tasks/mine/k-1');
    const heading = await screen.findByRole('heading', {
      name: summary.title,
    });
    expect(
      within(heading.closest('header')!).queryByRole('checkbox'),
    ).toBeNull();
  });

  it('reads as text for someone who cannot handle it, with no delete', async () => {
    detailAnswer = () => ({
      data: { ...detail, can: { handle: false, delete: false } },
    });
    await render('/tasks/mine/k-1');

    expect(
      await screen.findByText(enUS.tasks.detail.readOnly),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: enUS.tasks.transitions.complete }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: enUS.support.actions.moreActions }),
    );
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([
      enUS.tickets.tasks.copyLink,
    ]);
  });

  it('says a missing task is gone, without a retry', async () => {
    detailAnswer = () => apiError(404, 'TASK_NOT_FOUND');
    await render('/tasks/mine/k-1');

    expect(
      await screen.findByText(enUS.tasks.error.notFound),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Retry' }),
    ).not.toBeInTheDocument();
  });
});

describe("ticket's 任务 card", () => {
  it('marks a task on GitHub grey, and red when its issue cannot be read, saying why on hover', async () => {
    const external = {
      platform: 'github',
      key: 'noco/app#7',
      kind: 'issue',
      url: 'https://github.com/noco/app/issues/7',
      syncStatus: 'synced',
      syncError: null,
      syncedAt: null,
    };
    ticketTasks = () => ({
      data: [
        { ...summary, canUnlink: true, external },
        {
          ...summary,
          id: 'k-2',
          number: 1002,
          title: 'Lost issue',
          canUnlink: true,
          external: {
            ...external,
            key: 'noco/app#8',
            syncStatus: 'failed',
            syncError: 'GITHUB_NOT_FOUND',
          },
        },
      ],
    });
    await render('/card');
    const [followed, lost] = await screen.findAllByRole('checkbox');
    expect(followed.className).toContain('border-muted-foreground/40');
    expect(lost.className).toContain('border-destructive');
    await userEvent.hover(lost);
    await waitFor(() =>
      expect(
        document.querySelector('[data-slot="tooltip-content"]'),
      ).toHaveTextContent(enUS.tasks.external.failed),
    );
  });

  it('opens its task in a drawer over the ticket, which leads to the task page', async () => {
    await render('/from-ticket/tasks/k-1');
    const drawer = await screen.findByRole('dialog');
    // The task's page itself, its heading in the drawer.
    expect(
      await within(drawer).findByRole('heading', {
        level: 1,
        name: new RegExp(summary.title, 'u'),
      }),
    ).toBeInTheDocument();
    expect(drawer.querySelector('a[href="/tasks/all/k-1"]')).not.toBeNull();
    await userEvent.click(
      within(drawer).getByRole('button', { name: enUS.actions.close }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/from-ticket$/u,
      ),
    );
  });

  it('ticks a task off from the checkbox before its title, with no status tag', async () => {
    await render('/card');
    const box = await screen.findByRole('checkbox', {
      name: enUS.tickets.tasks.markDone.replace('{{title}}', summary.title),
    });
    expect(box).not.toBeChecked();
    // Overdue is a red clock in the card's narrow room, saying since when.
    expect(
      screen.getByText(new RegExp(`^${enUS.tasks.due.overdue} · `, 'u')),
    ).toHaveClass('sr-only');
    expect(screen.queryByText(enUS.tasks.status.todo)).toBeNull();
    // Hovering the mark says what pressing it does.
    await userEvent.hover(box);
    await waitFor(() =>
      expect(
        document.querySelector('[data-slot="tooltip-content"]'),
      ).toHaveTextContent(enUS.tickets.tasks.completeHint),
    );
    await userEvent.unhover(box);
    // Its link and taking it off the ticket are in the row's menu.
    await userEvent.click(
      screen.getByRole('button', { name: enUS.support.actions.moreActions }),
    );
    expect(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.unlinkAction,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: enUS.tickets.tasks.copyLink }),
    ).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(box);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'lifecycles/tasks/k-1/fire',
          method: 'POST',
          json: expect.objectContaining({ transition: 'complete' }),
        }),
      ),
    );
  });

  it('asks before taking a task off the ticket, and only then unlinks it', async () => {
    await render('/card');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.support.actions.moreActions,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.unlinkAction,
      }),
    );
    const confirm = await screen.findByRole('alertdialog');
    expect(
      within(confirm).getByText(enUS.tasks.unlinkConfirm.description),
    ).toBeInTheDocument();
    const unlinked = () =>
      api.mock.calls.filter(
        ([call]) =>
          call.method === 'DELETE' && call.path === 'tickets/t-1/tasks/k-1',
      ).length;
    expect(unlinked()).toBe(0);
    // Keeping it closes the question and sends nothing.
    await userEvent.click(
      within(confirm).getByRole('button', {
        name: enUS.tasks.unlinkConfirm.keep,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    );
    expect(unlinked()).toBe(0);
    await userEvent.click(
      screen.getByRole('button', { name: enUS.support.actions.moreActions }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.unlinkAction,
      }),
    );
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: enUS.tasks.unlinkConfirm.confirm,
      }),
    );
    await waitFor(() => expect(unlinked()).toBe(1));
  });

  it('focuses a newly linked task once, and later reloads leave focus where the user is', async () => {
    await render('/card-focus');

    const row = await screen.findByRole('link', { name: summary.title });
    await waitFor(() => expect(row).toHaveFocus());
    const reply = screen.getByRole('textbox', { name: 'Reply' });
    reply.focus();
    const reads = api.mock.calls.filter(
      ([call]) => call.path === 'tickets/t-1/tasks',
    ).length;
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() =>
      expect(
        api.mock.calls.filter(([call]) => call.path === 'tickets/t-1/tasks')
          .length,
      ).toBeGreaterThan(reads),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(reply).toHaveFocus();
  });

  it('reads its tasks five at a time, keeping those shown', async () => {
    let limits: unknown[] = [];
    ticketTasks = (call?: ApiCall) => {
      const limit = Number((call?.query as { limit?: string })?.limit ?? 5);
      limits = [...limits, limit];
      return {
        data: Array.from({ length: Math.min(limit, 7) }, (_, index) => ({
          ...summary,
          id: `k-${index}`,
          title: `Task ${index}`,
          canUnlink: true,
        })),
        meta: { total: 7 },
      };
    };
    await render('/card');
    expect(await screen.findAllByRole('checkbox')).toHaveLength(5);
    await userEvent.click(
      screen.getByRole('button', {
        name: enUS.support.loadMore_other.replace('{{count}}', '2'),
      }),
    );
    await waitFor(() =>
      expect(screen.getAllByRole('checkbox')).toHaveLength(7),
    );
    expect(limits).toEqual([5, 10]);
    // All of it read, nothing more to offer.
    expect(screen.queryByRole('button', { name: /Load more/u })).toBeNull();
  });

  it('previews a task on hover, and opens it only on a click', async () => {
    ticketTasks = () => ({
      data: [
        {
          ...summary,
          description: 'Ring **them** back. ![shot](attachment://f-1)',
          canUnlink: true,
        },
      ],
    });
    await render('/card');
    const link = await screen.findByRole('link', { name: summary.title });
    await userEvent.hover(link);
    expect(await screen.findByText('Ring them back.')).toBeInTheDocument();
    // Its number in the row and in the preview.
    expect(screen.getAllByText('T-1001')).toHaveLength(2);
    expect(screen.getByTestId('location')).not.toHaveTextContent('/tasks/');
    await userEvent.click(link);
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/card/tasks/k-1',
      ),
    );
  });

  it('lists linked tasks with their actions, and a retry when they fail to load', async () => {
    await render('/card');

    expect(
      await screen.findByRole('link', { name: summary.title }),
    ).toHaveAttribute('href', '/card/tasks/k-1');
    expect(
      screen.getByRole('button', {
        name: enUS.support.actions.moreActions,
      }),
    ).toBeInTheDocument();
    // One Add task menu holds the ways to add one.
    await userEvent.click(
      screen.getByRole('button', { name: enUS.tickets.tasks.add }),
    );
    expect(
      await screen.findByRole('menuitem', { name: enUS.tickets.tasks.new }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: enUS.tickets.tasks.link }),
    ).toBeInTheDocument();
    // Integrations: none connected here, so every one is unavailable.
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: enUS.tickets.tasks.fromIntegration,
      }),
    );
    const github = await screen.findByRole('menuitem', { name: /GitHub/u });
    expect(github).toHaveAttribute('aria-disabled', 'true');
    expect(github).toHaveTextContent(enUS.tickets.tasks.notConnected);
    for (const name of ['Linear', 'Jira', 'NocoStudio'])
      expect(
        screen.getByRole('menuitem', { name: new RegExp(name, 'u') }),
      ).toHaveAttribute('aria-disabled', 'true');
  });

  it('follows a GitHub issue in a dialog of its own, chosen from Add task: only the link, and GitHub’s refusal under it', async () => {
    externalPlatforms = [{ platform: 'github' }];
    const sent: unknown[] = [];
    createTask = (call) => {
      sent.push(call.json);
      return sent.length === 1
        ? apiError(400, 'GITHUB_NOT_FOUND')
        : { data: { ...detail, id: 'k-1', title: 'Export fails' } };
    };
    await render('/card');
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tickets.tasks.add }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.fromIntegration,
      }),
    );
    const github = await screen.findByRole('menuitem', { name: /GitHub/u });
    expect(github).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(github);
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.githubFollow,
      }),
    );

    const dialog = await screen.findByRole('dialog', {
      name: enUS.tasks.form.followTitle,
    });
    // Its words come from GitHub: no title or description to write.
    expect(within(dialog).queryByLabelText(/Title/u)).toBeNull();
    expect(
      within(dialog).queryByRole('textbox', {
        name: enUS.tasks.fields.description,
      }),
    ).toBeNull();
    expect(
      within(dialog).getByText(enUS.tasks.form.followHint),
    ).toBeInTheDocument();

    const create = within(dialog).getByRole('button', {
      name: enUS.actions.create,
    });
    await userEvent.click(create);
    const link = within(dialog).getByLabelText(
      new RegExp(enUS.tasks.external.linkLabel, 'u'),
    );
    expect(
      await within(dialog).findByText(enUS.tasks.form.issueRequired),
    ).toBeInTheDocument();
    expect(link).toHaveFocus();
    expect(sent).toEqual([]);

    await userEvent.type(link, 'noco/app#60');
    await userEvent.click(create);
    expect(
      await within(dialog).findByText(
        enUS.tasks.external.errors.GITHUB_NOT_FOUND,
      ),
    ).toBeInTheDocument();
    // The ticket it was opened from is linked at once.
    expect(sent[0]).toEqual({
      externalUrl: 'noco/app#60',
      externalPlatform: 'github',
      ownerId: expect.any(String),
      dueAt: null,
      ticketIds: ['t-1'],
    });

    await userEvent.click(create);
    await waitFor(() => expect(sent).toHaveLength(2));
  });

  it('names the task that already follows the issue, and links it to the ticket instead', async () => {
    externalPlatforms = [{ platform: 'github' }];
    createTask = () =>
      apiError(400, 'EXTERNAL_ALREADY_LINKED', {
        metadata: { taskId: 'k-9', number: 28 },
      });
    const linked: string[] = [];
    linkToTicket = (call) => {
      linked.push(call.path);
      return { data: { ...summary, id: 'k-9', title: 'Export fails' } };
    };
    await render('/card');
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tickets.tasks.add }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.fromIntegration,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /GitHub/u }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.githubFollow,
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(
      within(dialog).getByLabelText(
        new RegExp(enUS.tasks.external.linkLabel, 'u'),
      ),
      'noco/app#1',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    expect(
      await within(dialog).findByText(
        enUS.tasks.form.alreadyFollowed.replace('{{number}}', 'T-28'),
        { exact: false },
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.tasks.form.linkTaken.replace('{{number}}', 'T-28'),
      }),
    );
    await waitFor(() => expect(linked).toEqual(['tickets/t-1/tasks/k-9']));
  });

  it('says so, without a link to offer, when the task that follows the issue is on the ticket already', async () => {
    externalPlatforms = [{ platform: 'github' }];
    ticketTasks = () => ({
      data: [{ ...summary, id: 'k-9', canUnlink: true }],
    });
    createTask = () =>
      apiError(400, 'EXTERNAL_ALREADY_LINKED', {
        metadata: { taskId: 'k-9', number: 28 },
      });
    await render('/card');
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tickets.tasks.add }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.fromIntegration,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /GitHub/u }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.githubFollow,
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(
      within(dialog).getByLabelText(
        new RegExp(enUS.tasks.external.linkLabel, 'u'),
      ),
      'noco/app#1',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    expect(
      await within(dialog).findByText(enUS.tasks.form.takenOnTicket, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', {
        name: enUS.tasks.form.linkTaken.replace('{{number}}', 'T-28'),
      }),
    ).toBeNull();
  });

  it('opens a new GitHub issue from Add task in a dialog of its own: a title, a description and a repository', async () => {
    externalPlatforms = [{ platform: 'github' }];
    const sent: unknown[] = [];
    createTask = (call) => {
      sent.push(call.json);
      return sent.length === 1
        ? apiError(400, 'GITHUB_NOT_FOUND')
        : { data: { ...detail, id: 'k-1', title: 'Export fails' } };
    };
    await render('/card');
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tickets.tasks.add }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.fromIntegration,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /GitHub/u }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.githubOpen,
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: enUS.tasks.form.openTitle,
    });
    const repo = within(dialog).getByLabelText(
      new RegExp(enUS.tasks.external.createLabel, 'u'),
    );
    // No repository is chosen for the person: they pick it each time.
    expect(repo).toHaveValue('');
    await userEvent.type(
      within(dialog).getByLabelText(/Title/u),
      'Export fails',
    );
    await userEvent.type(repo, 'noco/app');
    await userEvent.click(within(dialog).getByLabelText(/Title/u));
    const create = within(dialog).getByRole('button', {
      name: enUS.actions.create,
    });
    await userEvent.click(create);
    // What GitHub said about the repository, under it.
    expect(
      await within(dialog).findByText(enUS.github.repoNotFound),
    ).toBeInTheDocument();
    expect(sent[0]).toEqual({
      title: 'Export fails',
      description: null,
      externalRepo: 'noco/app',
      externalPlatform: 'github',
      ownerId: expect.any(String),
      dueAt: null,
      ticketIds: ['t-1'],
    });
    await userEvent.click(create);
    await waitFor(() => expect(sent).toHaveLength(2));
  });

  it('shows a task as plain text without task view unless it is mine', async () => {
    ticketTasks = () => ({
      data: [{ ...summary, ownerId: 'someone', owner: null, canUnlink: false }],
    });
    await render('/card', {
      'resource:support.tasks': ['create'],
    });

    expect(await screen.findByText(summary.title)).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: summary.title }),
    ).not.toBeInTheDocument();
    // Without `handle` the menu has only the link.
    await userEvent.click(
      screen.getByRole('button', { name: enUS.support.actions.moreActions }),
    );
    expect(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.tasks.copyLink,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', {
        name: enUS.tickets.tasks.unlinkAction,
      }),
    ).not.toBeInTheDocument();
  });

  it('offers a retry when the tasks fail to load', async () => {
    ticketTasks = () => apiError(500);
    await render('/card');

    expect(
      await screen.findByText(enUS.tickets.tasks.failed),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});

describe("ticket timeline's task entries", () => {
  it('names the task by its number and title, and by its title once it is deleted', () => {
    const t = (key: string, options?: Record<string, unknown>) =>
      `${key} ${JSON.stringify(options)}`;
    const entry = (action: string, changes: unknown[]) =>
      ({
        id: 'e',
        ticketId: 't-1',
        at: '2026-10-29T08:00:00.000Z',
        type: 'activity',
        actorType: 'person',
        actorId: agent.id,
        actor: agent,
        content: null,
        action,
        changes,
        customerVisible: false,
      }) as Parameters<typeof activitySentences>[0];
    const refs = { users: {}, tags: {}, substatuses: {}, services: {} };
    const format = {} as Parameters<typeof activitySentences>[4];
    expect(
      activitySentences(
        entry('taskDeleted', [
          { field: 'taskTitle', from: 'Gone task', to: null },
        ]),
        refs,
        'Agent One',
        t,
        format,
      ),
    ).toEqual([
      `tickets.activity.taskDeleted ${JSON.stringify({ actor: 'Agent One', task: 'tickets.activity.taskRefTitle {"title":"Gone task"}' })}`,
    ]);
    expect(
      activitySentences(
        entry('taskStatusChanged', [
          { field: 'taskTitle', from: null, to: 'Call back' },
          { field: 'status', from: 'todo', to: 'done' },
        ]),
        refs,
        'Agent One',
        t,
        format,
      )[0],
    ).toContain('\\"title\\":\\"Call back\\"');
    // A task the timeline's refs know is named by its number too.
    const linked = activitySentences(
      entry('taskLinked', [
        { field: 'taskId', from: null, to: 'task-12' },
        { field: 'taskTitle', from: null, to: 'Retry the sync' },
      ]),
      { ...refs, tasks: { 'task-12': { number: 12 } } },
      'Agent One',
      t,
      format,
    )[0];
    // Unwrap the stand-in translation: the key, then its options as JSON.
    const options = (text: string) =>
      JSON.parse(text.slice(text.indexOf(' ') + 1)) as Record<string, string>;
    const task = options(linked).task;
    expect(task.startsWith('tickets.activity.taskRef ')).toBe(true);
    expect(options(task)).toEqual({
      number: 'tasks.numberLabel {"number":12}',
      title: 'Retry the sync',
    });
  });
});

describe('an unknown result (5xx) on a task write', () => {
  const noteOf = (content: string, id: string) => ({
    id,
    taskId: 'k-1',
    at: new Date().toISOString(),
    type: 'note',
    actorType: 'person',
    actorId: agent.id,
    actor: agent,
    content,
    action: null,
    changes: null,
  });

  it('checks the history, finds the note, and releases the composer for the next one', async () => {
    let calls = 0;
    const saved: ReturnType<typeof noteOf>[] = [];
    entriesAnswer = () => ({ ...entries, data: [...entries.data, ...saved] });
    postNote = (call) => {
      calls += 1;
      if (calls === 1) return apiError(500);
      const note = noteOf(
        (call.json as { content: string }).content,
        `n-${calls}`,
      );
      saved.push(note);
      return { data: { entries: [note], task: detail } };
    };
    await render('/tasks/mine/k-1');
    const composer = await screen.findByRole('region', {
      name: enUS.tasks.composer.label,
    });
    // The comment box is rich text: its editor takes the words, as typing would.
    const box = within(composer).getByRole('textbox');
    const editor = (box as HTMLElement & { editor: Editor }).editor;
    const write = (words: string) =>
      act(() => {
        editor.view.dispatch(editor.state.tr.insertText(words));
      });
    write('Called the vendor.');
    await userEvent.click(
      within(composer).getByRole('button', { name: enUS.tasks.composer.send }),
    );
    expect(
      await within(composer).findByText(enUS.support.unknownOutcome.message),
    ).toBeInTheDocument();
    expect(
      within(composer).queryByText(enUS.tasks.composer.failed),
    ).not.toBeInTheDocument();

    // Without resolving it, a changed note is explained, not sent.
    write(' Twice.');
    await userEvent.click(
      within(composer).getByRole('button', { name: enUS.tasks.composer.send }),
    );
    expect(
      await within(composer).findByText(
        new RegExp(enUS.support.unknownOutcome.blocked, 'u'),
      ),
    ).toBeInTheDocument();
    expect(
      keys.filter((item) => item.path === 'tasks/k-1/entries'),
    ).toHaveLength(1);

    // The first note did reach the server: the check finds it and releases the composer.
    saved.push(noteOf('Called the vendor.', 'n-1'));
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.support.unknownOutcome.check,
      }),
    );
    await waitFor(() =>
      expect(
        within(composer).queryByRole('button', {
          name: enUS.support.unknownOutcome.check,
        }),
      ).not.toBeInTheDocument(),
    );
    // The edited text is not the one found, so it stays for its own send.
    expect(editor.getText()).toBe('Called the vendor. Twice.');
    await userEvent.click(
      within(composer).getByRole('button', { name: enUS.tasks.composer.send }),
    );
    expect(
      await screen.findByText('Called the vendor. Twice.'),
    ).toBeInTheDocument();
    const sends = keys.filter((item) => item.path === 'tasks/k-1/entries');
    expect(sends).toHaveLength(2);
    expect(sends[1]?.key).not.toBe(sends[0]?.key);
  });

  it('creates a task by sending the same request again with the same key', async () => {
    const sent: unknown[] = [];
    createTask = ({ json }) => {
      sent.push(json);
      return sent.length === 1 ? apiError(500) : { data: detail };
    };
    await render('/tasks/mine/new');
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Title/u), 'Call back');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    await userEvent.click(
      await within(dialog).findByRole('button', {
        name: enUS.support.unknownOutcome.resend,
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/tasks/mine/k-1',
      ),
    );
    const creates = keys.filter((item) => item.path === 'tasks');
    expect(creates).toHaveLength(2);
    expect(creates[1]?.key).toBe(creates[0]?.key);
    expect(sent[1]).toEqual(sent[0]);
  });
});

it.each([false, true])(
  'explains invalid input for quick tasks (following: %s)',
  async (following) => {
    externalPlatforms = [{ platform: 'github' }];
    createTask = () => apiError(400, 'INVALID_INPUT');
    await render('/tasks/mine');
    if (following) {
      await userEvent.click(
        await screen.findByRole('button', {
          name: enUS.tickets.tasks.fromIntegration,
        }),
      );
      await userEvent.click(
        await screen.findByRole('menuitem', { name: /GitHub/u }),
      );
      await userEvent.click(
        await screen.findByRole('menuitem', {
          name: enUS.tickets.tasks.githubFollow,
        }),
      );
    } else
      await userEvent.click(
        await screen.findByRole('button', { name: enUS.tasks.new }),
      );
    await userEvent.type(
      await screen.findByRole('textbox', {
        name: following
          ? enUS.tasks.external.linkLabel
          : enUS.tasks.fields.title,
      }),
      'Test{Enter}',
    );
    expect(
      await screen.findByText(
        following
          ? enUS.tasks.external.errors.INVALID_INPUT
          : enUS.tasks.form.createFailed,
      ),
    ).toBeTruthy();
  },
);
