import { realtimeClientToken } from '@nocobase/app-client';
import type { ApiCall } from '@nocobase/app-testing/client';
import enUSInbox from '../../client/extensions/nocobase-inbox/locales/en-US.js';
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useContext } from 'react';
import { Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TooltipProvider } from '../../client/components/ui/tooltip';
import { AppNavigationBadgesContext } from '../../client/layouts/app-navigation-badges.js';
import NotificationPreferencesPage from '../../client/pages/account/notifications.js';
import { InboxNavigationBadges } from '../../client/pages/inbox/badge.js';
import { InboxHeaderButton } from '../../client/pages/inbox/header-button.js';
import InboxPage from '../../client/pages/inbox/index.js';
import ScheduledTasksPage from '../../client/pages/settings/scheduled-tasks/index.js';
import {
  agent,
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

// The inbox: the support notifications worded from their notices, an approval waiting on the viewer among them, the
// header's Inbox button with its unread count, the sidebar counts, the personal Notification settings page and
// Settings → Scheduled tasks, against the server contract (server/routes/support/inbox.ts, the approvals list and the
// scheduler plugin's routes).

const wang = { id: 'u-wang', name: 'Wang Fang' };
const refund = { id: 'i-refund', key: 'refund', name: null };
const decision = (id: string, number: number, submittedAt: string) => ({
  id,
  number,
  status: 'pending',
  item: refund,
  ticket: { id: 't-1', number: 1009, title: 'Export fails' },
  amount: '1200.00',
  applicant: { id: 'u-li', name: 'Li Lei' },
  approver: agent,
  submittedAt,
  decidedAt: null,
  createdAt: submittedAt,
  updatedAt: submittedAt,
});
const waiting = [
  decision('a-1', 12, '2026-10-29T08:00:00.000Z'),
  decision('a-2', 13, '2026-10-29T09:00:00.000Z'),
];
const detailOf = (id: string, number: number) => ({
  ...decision(id, number, '2026-10-29T08:00:00.000Z'),
  ticket: {
    id: 't-1',
    number: 1009,
    title: 'Export fails',
    status: 'pending',
    company: null,
    canOpen: true,
  },
  description: 'Refund the March fee.',
  approverSource: 'manual',
  rule: null,
  decisionComment: null,
  statusChangedAt: '2026-10-29T08:00:00.000Z',
  version: 2,
  suggestedApprover: null,
  isApplicant: false,
  isApprover: true,
  available: [],
  can: {
    edit: false,
    delete: false,
    submit: false,
    withdraw: false,
    decide: true,
  },
  history: [],
});

const messages = [
  {
    id: 'm-1',
    deliveryId: 'd-1',
    notificationId: 'n-1',
    title: '工单分给你',
    body: '王芳把 #1009 分给了你',
    target: { type: 'route', path: '/my-tickets/t-1' },
    createdAt: '2026-10-30T08:00:00.000Z',
  },
  {
    id: 'm-2',
    deliveryId: 'd-2',
    notificationId: 'n-2',
    title: '新消息',
    body: '李雷：打印机还是不行',
    target: { type: 'route', path: '/my-tickets/t-1' },
    readAt: '2026-10-30T07:30:00.000Z',
    createdAt: '2026-10-30T07:00:00.000Z',
  },
  {
    id: 'm-3',
    deliveryId: 'd-3',
    notificationId: 'n-3',
    title: 'Something new',
    body: 'A type this client does not know.',
    createdAt: '2026-10-30T06:00:00.000Z',
  },
];
const ticket = { id: 't-1', number: 1009, title: 'Export fails' };
const notices = [
  {
    notificationId: 'n-1',
    source: 'support',
    kind: 'info',
    type: 'ticketAssigned',
    subject: { type: 'ticket', id: 't-1', label: '#1009' },
    decisionKey: null,
    data: { actor: wang, ticket },
    count: 1,
    resolvedAt: null,
    outcome: null,
  },
  {
    notificationId: 'n-2',
    source: 'support',
    kind: 'info',
    type: 'ticketCustomerMessage',
    subject: { type: 'ticket', id: 't-1', label: '#1009' },
    decisionKey: null,
    data: {
      ticket,
      customer: { id: 'c-li', name: 'Li Lei' },
      excerpt: 'The printer still fails',
      role: 'owner',
      entryId: 'e-9',
      recordedBy: { id: agent.id, name: agent.name },
    },
    count: 1,
    resolvedAt: null,
    outcome: null,
  },
];

const deciding: Grants = {
  'composite:support.approvals': ['view', 'decide'],
};

let decisionsAnswer: () => unknown;
let messagesAnswer: (call: ApiCall) => unknown;
let detailA1: () => unknown;
let noticesAnswer: () => unknown;
let watched: { topic: string; onEvent?: (payload: unknown) => void }[] = [];
let preferencesAnswer: (call: ApiCall) => unknown;
let schedulesAnswer: (call: ApiCall) => unknown;
let tasksAnswer: (call: ApiCall) => unknown;

const api = vi.fn((call: ApiCall): unknown => {
  const { method, path } = call;
  if (method === 'GET' && path === 'notificationInApp/messages')
    return messagesAnswer(call);
  if (method === 'GET' && path.startsWith('notificationInApp/'))
    return { data: { count: 1 } };
  if (method === 'POST' && path.endsWith('/markRead'))
    return {
      data: { ...messages[0], readAt: '2026-10-30T09:00:00.000Z' },
    };
  if (method === 'DELETE' && path.startsWith('notificationInApp/messages/'))
    return new Response(null, { status: 204 });
  if (method === 'GET' && path === 'inbox/notices') return noticesAnswer();
  if (method === 'GET' && path === 'approvals') return decisionsAnswer();
  if (method === 'GET' && path === 'approvals/a-1') return detailA1();
  if (method === 'GET' && path === 'tasks') return tasksAnswer(call);
  if (method === 'GET' && path === 'formRequests')
    return { data: [], meta: { page: 1, pageSize: 1, total: 3 } };
  if (path === 'me/notificationPreferences') return preferencesAnswer(call);
  if (path.startsWith('scheduler/schedules')) return schedulesAnswer(call);
  return apiError(404, 'NOT_HANDLED');
});

function ShellBadge(): ReactElement {
  const badges = useContext(AppNavigationBadgesContext);
  return (
    <>
      {/* The header action the application registers before the account menu (`client/header-actions.ts`). */}
      <div data-testid='shell-header'>
        <InboxHeaderButton />
      </div>
      <output data-testid='shell-tasks'>{String(badges.tasks ?? 0)}</output>
      <output data-testid='shell-approvals'>
        {String(badges.approvals ?? 0)}
      </output>
      <output data-testid='shell-forms'>
        {String(badges.formRequests ?? 0)}
      </output>
    </>
  );
}

function render(
  route: string,
  grants: Grants = deciding,
  locale: 'en-US' | 'zh-CN' = 'en-US',
) {
  return renderSupport(
    <TooltipProvider>
      <Routes>
        <Route path='/inbox' element={<InboxPage />} />
        <Route element={<InboxNavigationBadges />}>
          <Route path='/shell' element={<ShellBadge />} />
        </Route>
        <Route
          path='/account/notifications'
          element={<NotificationPreferencesPage />}
        />
        <Route
          path='/settings/scheduled-tasks'
          element={<ScheduledTasksPage />}
        />
        <Route path='*' element={<p>Elsewhere</p>} />
      </Routes>
    </TooltipProvider>,
    {
      route,
      grants,
      api,
      locale,
      services: (app) => {
        // Keep the realtime hooks real while opening no WebSocket in a page test.
        const realtime = app.container.resolve(realtimeClientToken);
        vi.spyOn(realtime, 'watch').mockImplementation(((
          topic: string,
          options?: { onEvent?: (payload: unknown) => void },
        ) => {
          watched.push({ topic, onEvent: options?.onEvent });
          return { close: vi.fn() };
        }) as never);
        vi.spyOn(realtime, 'subscribe').mockReturnValue(vi.fn());
        vi.spyOn(realtime, 'onOpen').mockReturnValue(vi.fn());
      },
    },
  );
}

const location = () => screen.getByTestId('location').textContent ?? '';

beforeEach(() => {
  api.mockClear();
  decisionsAnswer = () => ({
    data: waiting,
    meta: { page: 1, pageSize: 100, total: 2 },
  });
  detailA1 = () => ({ data: detailOf('a-1', 12) });
  noticesAnswer = () => ({ data: notices });
  messagesAnswer = () => ({ data: messages, meta: {} });
  watched = [];
  preferencesAnswer = () => apiError(500);
  schedulesAnswer = () => apiError(500);
  tasksAnswer = () => apiError(500);
});

afterEach(() => {
  document
    .querySelectorAll('[data-test-toast]')
    .forEach((node) => node.remove());
});

describe('inbox: 审批待我处理', () => {
  const requested = {
    notificationId: 'n-4',
    source: 'support',
    kind: 'info',
    type: 'approvalRequested',
    subject: { type: 'approval', id: 'a-1', label: 'A-12' },
    decisionKey: null,
    data: {
      approval: { id: 'a-1', number: 12, item: refund },
      applicant: { id: 'u-li', name: 'Li Lei' },
    },
    count: 1,
    resolvedAt: null,
    outcome: null,
  };
  const requestedMessage = {
    id: 'm-4',
    deliveryId: 'd-4',
    notificationId: 'n-4',
    title: 'Li Lei 提交了 A-12，等你审批',
    body: '退款',
    target: { type: 'route', path: '/approvals/approver/a-1' },
    createdAt: '2026-10-30T09:00:00.000Z',
  };

  it('tells of an approval waiting on me as a notification, and decides nothing in the inbox', async () => {
    const user = userEvent.setup();
    noticesAnswer = () => ({ data: [requested, ...notices] });
    messagesAnswer = () => ({
      data: [requestedMessage, ...messages],
      meta: {},
    });
    await render('/inbox?item=m-4');
    const pane = await screen.findByRole('article');
    expect(
      await within(pane).findByText('Li Lei submitted it for your decision'),
    ).toBeVisible();
    expect(within(pane).getByText('Approval waiting for me')).toBeVisible();
    // What is asked, from the approval itself.
    expect(
      await within(pane).findByText('Refund the March fee.'),
    ).toBeVisible();
    // It is decided on its own page: the inbox offers the way there and no decision.
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
    await user.click(
      within(pane).getAllByRole('button', { name: 'Open approval' })[0],
    );
    await waitFor(() => expect(location()).toBe('/approvals/approver/a-1'));
    // No list of waiting approvals is read for the inbox.
    expect(
      api.mock.calls.some(
        ([request]) =>
          request.path === 'approvals' && request.query?.sort !== undefined,
      ),
    ).toBe(false);
  });

  it('is one list: no views to choose between and no kind filter, the unread count in their place', async () => {
    await render('/inbox');
    expect(
      (await screen.findAllByText(/Wang Fang assigned it to you/u))[0],
    ).toBeVisible();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(
      screen.queryByRole('combobox', { name: enUSInbox['inbox.kinds.label'] }),
    ).toBeNull();
    expect(await screen.findByText('1 unread')).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Notification settings' }),
    ).toHaveAttribute('href', '/settings/notification-preferences');
  });

  it('opens from the header on every staff page, with the count of unread notifications', async () => {
    await render('/shell');
    const header = screen.getByTestId('shell-header');
    const button = await within(header).findByRole('button', {
      name: 'Inbox, 1 unread',
    });
    expect(button).toHaveAttribute('href', '/inbox');
    expect(button).toHaveTextContent('1');
  });

  it('says when refreshing the notifications fails, above the ones it could not refresh', async () => {
    await render('/inbox');
    const notice = (
      await screen.findAllByText(/Wang Fang assigned it to you/u)
    )[0];
    expect(notice).toBeVisible();
    messagesAnswer = () => apiError(500);
    fireEvent.focus(window);
    // The items' query retries first, as every query of this cache does.
    expect(
      await screen.findByText(
        enUSInbox['inbox.refreshFailed'],
        {},
        { timeout: 15_000 },
      ),
    ).toBeVisible();
    expect(
      screen.getAllByText(/Wang Fang assigned it to you/u)[0],
    ).toBeVisible();
  }, 20_000);

  it('says when loading more fails, and keeps what it listed', async () => {
    messagesAnswer = () => ({
      data: messages,
      meta: { nextPageToken: 'next' },
    });
    await render('/inbox');
    const more = await screen.findByRole('button', {
      name: enUSInbox['inbox.loadMore'],
    });
    messagesAnswer = () => apiError(500);
    await userEvent.click(more);
    expect(
      await screen.findByText(
        enUSInbox['inbox.loadMoreFailed'],
        {},
        { timeout: 15_000 },
      ),
    ).toBeVisible();
    expect(
      screen.getAllByText(/Wang Fang assigned it to you/u)[0],
    ).toBeVisible();
    expect(screen.queryByText(enUSInbox['inbox.refreshFailed'])).toBeNull();
  }, 20_000);
});

describe('sidebar counts', () => {
  it('counts the web form’s waiting requests for who may read them, and nothing for anyone else', async () => {
    await render('/shell', {
      ...deciding,
      'settings:support.formRequests': ['read'],
    });
    await waitFor(() =>
      expect(screen.getByTestId('shell-forms')).toHaveTextContent('3'),
    );
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'formRequests',
        query: expect.objectContaining({ view: 'pending' }),
      }),
    );
    cleanup();
    api.mockClear();
    await render('/shell');
    expect(await screen.findByTestId('shell-forms')).toHaveTextContent('0');
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ path: 'formRequests' }),
    );
  });
});

describe('inbox: 通知', () => {
  it('words each support type from its data in the viewer’s language, whatever the server wrote', async () => {
    await render('/inbox', {});
    expect(
      (await screen.findAllByText(/Wang Fang assigned it to you/u))[0],
    ).toBeVisible();
    expect(
      screen.getByText(
        /Li Lei: The printer still fails \(recorded by Agent One\)/u,
      ),
    ).toBeVisible();
    // A type this client does not know reads as the server sent it.
    expect(screen.getAllByText('Something new')[0]).toBeVisible();
  });

  it('says who mentioned the viewer in a task comment, and opens the task', async () => {
    messagesAnswer = () => ({
      data: [
        {
          id: 'm-9',
          deliveryId: 'd-9',
          notificationId: 'n-9',
          title: 'Wang Fang mentioned you in a task comment',
          body: 'Plan the integration',
          target: { type: 'route', path: '/tasks/mine/k-1' },
          createdAt: '2026-10-30T08:00:00.000Z',
        },
      ],
      meta: {},
    });
    noticesAnswer = () => ({
      data: [
        {
          notificationId: 'n-9',
          source: 'support',
          kind: 'info',
          type: 'taskMentioned',
          subject: { type: 'task', id: 'k-1', label: null },
          decisionKey: null,
          data: {
            actor: wang,
            task: { id: 'k-1', title: 'Plan the integration' },
          },
          count: 1,
          resolvedAt: null,
          outcome: null,
        },
      ],
    });
    await render('/inbox', {});
    expect(
      (await screen.findAllByText(/Wang Fang mentioned you in a comment/u))[0],
    ).toBeVisible();
    expect(screen.getAllByText('Plan the integration')[0]).toBeVisible();
  });

  it('words them in Chinese for a Chinese viewer', async () => {
    await render('/inbox', {}, 'zh-CN');
    expect((await screen.findAllByText(/Wang Fang分给了你/u))[0]).toBeVisible();
    expect(
      screen.getByText(/Li Lei：The printer still fails（Agent One代录）/u),
    ).toBeVisible();
  });

  it('still lists the items when their notices cannot be read', async () => {
    const original = api.getMockImplementation()!;
    api.mockImplementation((call) =>
      call.path === 'inbox/notices' ? apiError(500) : original(call),
    );
    try {
      await render('/inbox', {});
      expect(await screen.findAllByText('工单分给你')).not.toHaveLength(0);
    } finally {
      api.mockImplementation(original);
    }
  });
});

describe('通知设置', () => {
  const record = (version: number, ticketAssigned = true) => ({
    types: {
      ticketAssigned,
      taskAssigned: true,
      ticketCustomerMessage: true,
      ticketSlaWarning: true,
      ticketSlaBreached: true,
      taskDueSoon: true,
      serviceExpiring: true,
      approvalDecided: true,
    },
    version,
    updatedAt: null,
  });

  it('saves a switched type at once with the version read, and says so', async () => {
    const user = userEvent.setup();
    preferencesAnswer = (call) =>
      call.method === 'PUT' ? { data: record(1, false) } : { data: record(0) };
    const view = await render('/account/notifications');
    // An approval waiting on me is a notification like the others: a switch, not a fixed line.
    const decisions = await screen.findByRole('switch', {
      name: 'Approval waiting for me',
    });
    expect(decisions).toBeChecked();
    expect(decisions).not.toHaveAttribute('aria-disabled', 'true');
    const assigned = screen.getByRole('switch', {
      name: 'Ticket assigned to me',
    });
    expect(assigned).toHaveAccessibleDescription(
      'When someone else or an assignment rule makes you a ticket’s owner',
    );
    await user.click(assigned);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'me/notificationPreferences',
          method: 'PUT',
          json: { version: 0, types: { ticketAssigned: false } },
        }),
      ),
    );
    await waitFor(() =>
      expect(view.toasts()).toEqual([
        expect.objectContaining({
          type: 'success',
          title: 'Turned off "Ticket assigned to me"',
        }),
      ]),
    );
    expect(assigned).not.toBeChecked();
    expect(assigned).toHaveFocus();
  });

  it('re-sends a change once on a stale version when the latest still differs', async () => {
    const user = userEvent.setup();
    let puts = 0;
    preferencesAnswer = (call) => {
      if (call.method !== 'PUT') return { data: record(0) };
      puts += 1;
      return puts === 1
        ? apiError(409, 'RECORD_CHANGED', {
            metadata: { record: record(4) },
          })
        : { data: record(5, false) };
    };
    await render('/account/notifications');
    await user.click(
      await screen.findByRole('switch', { name: 'Ticket assigned to me' }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PUT',
          json: { version: 4, types: { ticketAssigned: false } },
        }),
      ),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Ticket assigned to me' }),
      ).not.toBeChecked(),
    );
  });

  it('switches back with a retry when the outcome is unknown', async () => {
    const user = userEvent.setup();
    preferencesAnswer = (call) =>
      call.method === 'PUT' ? apiError(503) : { data: record(0) };
    await render('/account/notifications');
    const assigned = await screen.findByRole('switch', {
      name: 'Ticket assigned to me',
    });
    await user.click(assigned);
    expect(
      await screen.findByText(
        'Couldn’t confirm that "Ticket assigned to me" was saved.',
      ),
    ).toBeVisible();
    expect(assigned).toBeChecked();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  });
});

describe('定时任务', () => {
  const reminders = {
    id: 's-1',
    appName: 'main',
    key: 'support.reminders',
    title: 'Support reminders',
    description: 'Server words',
    cron: '*/5 * * * *',
    timezone: 'UTC',
    enabled: true,
    targetType: 'app.support-reminders',
    lifecycleState: 'active',
    definitionHash: 'h',
    runCount: 12,
    completedCount: 11,
    nextRunAt: '2026-10-30T10:05:00.000Z',
    lastRunAt: '2026-10-30T10:00:00.000Z',
    scheduleStatus: 'active',
    targetState: 'ready',
    targetSummary: { targetLabel: 'app.support-reminders' },
  };
  const access: Grants = { 'page:scheduler.schedules': ['access'] };

  it('lists the reminder task in the application’s words, and pauses it only after asking', async () => {
    const user = userEvent.setup();
    schedulesAnswer = (call) =>
      call.method === 'POST'
        ? { data: { ...reminders, enabled: false, scheduleStatus: 'paused' } }
        : { data: [reminders], meta: { page: 1, pageSize: 100, total: 1 } };
    const view = await render('/settings/scheduled-tasks', access);
    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: 'Ticket and task reminders' }),
      ).toBeVisible(),
    );
    const toggle = () =>
      screen.getByRole('switch', {
        name: 'Enable "Ticket and task reminders"',
      });
    await user.click(toggle());
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Pause scheduled task "Ticket and task reminders"?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(toggle()).toBeChecked();
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: 'POST' }),
    );
    await user.click(toggle());
    await user.click(
      within(
        await screen.findByRole('alertdialog', {
          name: /Pause scheduled task/u,
        }),
      ).getByRole('button', { name: 'Pause' }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'scheduler/schedules/s-1/disable',
        }),
      ),
    );
    await waitFor(() =>
      expect(view.toasts()).toEqual([
        expect.objectContaining({
          type: 'success',
          title: 'Paused "Ticket and task reminders"',
        }),
      ]),
    );
    await waitFor(() => expect(toggle()).not.toBeChecked());
  });

  it('says where scheduled tasks come from when there are none', async () => {
    schedulesAnswer = () => ({
      data: [],
      meta: { page: 1, pageSize: 100, total: 0 },
    });
    await render('/settings/scheduled-tasks', access);
    expect(await screen.findByText('No scheduled tasks')).toBeVisible();
    expect(
      screen.getByText(
        'Scheduled tasks are defined by the application and appear here once it is deployed.',
      ),
    ).toBeVisible();
  });
});

describe('inbox: review additions', () => {
  it('shows nothing selected until the viewer picks an item, and never an item before its notice', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    noticesAnswer = () => gate.then(() => ({ data: notices }));
    await render('/inbox', {});
    // While the notices load, no item (and so none of the server's own words) is shown.
    expect(screen.queryByText('工单分给你')).toBeNull();
    release();
    expect(
      (await screen.findAllByText(/Wang Fang assigned it to you/u))[0],
    ).toBeVisible();
    expect(screen.getByText('Select an item to view it')).toBeVisible();
    expect(screen.queryByText('工单分给你')).toBeNull();
  });

  it('words an assignment by a rule', async () => {
    noticesAnswer = () => ({
      data: [{ ...notices[0], data: { actor: null, ticket } }],
    });
    await render('/inbox', {});
    expect(
      (await screen.findAllByText(/Assigned to you by a rule/u))[0],
    ).toBeVisible();
  });

  it('focuses the next card after deleting a notification from its pane', async () => {
    const user = userEvent.setup();
    await render('/inbox?item=m-1', {});
    const pane = await screen.findByRole('article');
    await user.click(within(pane).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(location()).toBe('/inbox?item=m-2'));
    await waitFor(() =>
      expect(
        document.activeElement?.closest('[data-inbox-item]'),
      ).toHaveAttribute('data-inbox-item', 'm-2'),
    );
  });

  it('counts my tasks still to do beside Tasks, and again when tasks change (support:tasks)', async () => {
    tasksAnswer = () => ({
      data: [],
      meta: { page: 1, pageSize: 1, total: 3 },
    });
    await render('/shell', {
      ...deciding,
      'page:support.tasks': ['access'],
    });
    await waitFor(() =>
      expect(screen.getByTestId('shell-tasks')).toHaveTextContent('3'),
    );
    const call = api.mock.calls
      .map(([request]) => request)
      .find((request) => request.path === 'tasks');
    // The Mine tab's own query: mine, status left to its default of to do.
    expect(call?.query).toMatchObject({ view: 'mine' });
    expect(call?.query).not.toHaveProperty('status');
    tasksAnswer = () => ({
      data: [],
      meta: { page: 1, pageSize: 1, total: 2 },
    });
    const topic = watched.find((entry) => entry.topic === 'support:tasks');
    expect(topic).toBeDefined();
    topic?.onEvent?.({ payload: { ids: ['k-1'] } });
    await waitFor(() =>
      expect(screen.getByTestId('shell-tasks')).toHaveTextContent('2'),
    );
  });

  it('shows no task count to who may not open Tasks', async () => {
    tasksAnswer = () => ({
      data: [],
      meta: { page: 1, pageSize: 1, total: 3 },
    });
    await render('/shell');
    // The other counts were asked for, so the task count had its chance.
    await waitFor(() =>
      expect(
        api.mock.calls.some(([request]) => request.path === 'approvals'),
      ).toBe(true),
    );
    expect(screen.getByTestId('shell-tasks')).toHaveTextContent('0');
    expect(api.mock.calls.some(([request]) => request.path === 'tasks')).toBe(
      false,
    );
  });

  it('reads Approvals’ count again when the approval queue changes (support:inbox)', async () => {
    decisionsAnswer = () => ({
      data: [waiting[0]],
      meta: { page: 1, pageSize: 1, total: 1 },
    });
    await render('/shell');
    await waitFor(() =>
      expect(screen.getByTestId('shell-approvals')).toHaveTextContent('1'),
    );
    decisionsAnswer = () => ({
      data: waiting,
      meta: { page: 1, pageSize: 1, total: 2 },
    });
    const topic = watched.find((entry) => entry.topic === 'support:inbox');
    expect(topic).toBeDefined();
    topic?.onEvent?.({ reason: 'decisions' });
    await waitFor(() =>
      expect(screen.getByTestId('shell-approvals')).toHaveTextContent('2'),
    );
  });

  it('counts the approvals waiting on me beside Approvals, as its Assigned to me tab does', async () => {
    await render('/shell');
    await waitFor(() =>
      expect(screen.getByTestId('shell-approvals')).toHaveTextContent('2'),
    );
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'approvals',
        query: {
          view: 'approver',
          status: 'pending',
          page: '1',
          pageSize: '1',
        },
      }),
    );
  });

  it('shows no approval count to who may not decide', async () => {
    await render('/shell', { 'page:support.tasks': ['access'] });
    await waitFor(() =>
      expect(api.mock.calls.some(([request]) => request.path === 'tasks')).toBe(
        true,
      ),
    );
    expect(screen.getByTestId('shell-approvals')).toHaveTextContent('0');
    expect(
      api.mock.calls.some(([request]) => request.path === 'approvals'),
    ).toBe(false);
  });

  it.each([
    [401, 'Sign in again'],
    [403, null],
    [500, 'Retry'],
  ])('通知设置 explains a failed load (%i)', async (status, button) => {
    preferencesAnswer = () => apiError(status);
    await render('/account/notifications');
    if (button)
      expect(await screen.findByRole('button', { name: button })).toBeVisible();
    else expect(await screen.findByText(/permission/u)).toBeVisible();
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
