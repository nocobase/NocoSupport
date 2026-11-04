import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Outlet, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import CompanyTicketsTab from '../../client/pages/support/companies/detail/tickets.js';
import TicketStatusesPage from '../../client/pages/support/ticket-statuses/index.js';
import WorkflowExecutionsPage from '../../client/pages/support/workflows/executions.js';
import { NotificationLogsView } from '../../client/extensions/nocobase-notification-logs-ui/page.js';
import { agent, apiError, renderSupport } from '../helpers/support-client.js';

const ticket = {
  id: 't-1',
  number: 1024,
  title: 'Console shows a blank page',
  status: 'pending',
  substatus: {
    id: 's-new',
    key: 'new',
    name: null,
    status: 'pending',
    needsPausedUntil: false,
    isDefault: true,
    enabled: true,
    sort: 0,
    builtIn: true,
  },
  priority: 'urgent',
  source: 'manual',
  company: { id: 'c-1', name: 'Acme Robotics', shortName: 'Acme' },
  contact: { id: 'p-1', name: 'Li Lei' },
  serviceId: 'svc-1',
  ownerId: agent.id,
  owner: agent,
  participantIds: [],
  tags: [],
  sla: { status: 'none', dueAt: null },
  createdAt: '2026-10-29T08:00:00.000Z',
  updatedAt: '2026-10-29T09:00:00.000Z',
};

it('moves back from a page the last row left, rather than loading forever without a pager', async () => {
  // Page 2 held one row, which is gone by the time it is asked for: 20 tickets remain.
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'tickets') {
      const page = Number(call.query?.page ?? 1);
      if (page === 2)
        return { data: [], meta: { page: 2, pageSize: 20, total: 20 } };
      return { data: [ticket], meta: { page: 1, pageSize: 20, total: 21 } };
    }
    return apiError(404, 'NOT_HANDLED');
  });
  renderSupport(
    <Routes>
      <Route
        path='/companies/c-1'
        element={
          <Outlet
            context={{
              company: { id: 'c-1', name: 'Acme Robotics' },
              contact: null,
              reloadCompany: () => {},
              focusTitle: () => {},
            }}
          />
        }
      >
        <Route path='tickets' element={<CompanyTicketsTab />} />
      </Route>
    </Routes>,
    {
      route: '/companies/c-1/tickets',
      grants: { 'composite:support.tickets': ['view'] },
      api,
    },
  );
  expect(await screen.findByText(ticket.title)).toBeInTheDocument();
  api.mockClear();

  await userEvent.click(screen.getByRole('button', { name: /next page/iu }));

  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'tickets',
        query: expect.objectContaining({ page: '2' }),
      }),
    ),
  );
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'tickets',
        query: expect.objectContaining({ page: '1' }),
      }),
    ),
  );
  expect(await screen.findByText(ticket.title)).toBeInTheDocument();
  expect(screen.queryByText(enUS.listFeedback.loading)).not.toBeInTheDocument();
});

it('says so when a refresh fails, above the rows it could not refresh', async () => {
  const row = {
    id: 's-progress',
    key: 'inProgress',
    name: null,
    status: 'pending',
    enabled: true,
    isDefault: false,
    builtIn: true,
    needsPausedUntil: false,
    sort: 1,
    version: 1,
    ticketCount: 2,
  };
  let refreshFails = false;
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'ticketSubstatuses')
      return refreshFails ? apiError(500) : { data: [row] };
    if (call.method === 'PATCH' && call.path === `ticketSubstatuses/${row.id}`)
      return { data: { ...row, enabled: false, version: 2 } };
    return apiError(404, 'NOT_HANDLED');
  });
  renderSupport(
    <Routes>
      <Route
        path='/settings/ticket-statuses'
        element={<TicketStatusesPage />}
      />
    </Routes>,
    {
      route: '/settings/ticket-statuses',
      grants: { 'settings:support.ticketStatuses': ['read', 'update'] },
      api,
    },
  );
  const toggle = await screen.findByRole('switch', {
    name: enUS.ticketStatuses.fields.enabled,
  });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();

  refreshFails = true;
  await userEvent.click(toggle);

  expect(
    await screen.findByText(enUS.support.error.requestFailed),
  ).toBeInTheDocument();
  expect(screen.getByRole('switch')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
});

const execution = {
  recordId: 't-1',
  number: 1024,
  title: 'Console shows a blank page',
  state: 'pending',
  substatusId: null,
  ownerId: null,
  owner: null,
  statusChangedAt: '2026-10-29T08:00:00.000Z',
  createdAt: '2026-10-29T08:00:00.000Z',
};

function renderExecutions(api: (call: ApiCall) => unknown, route: string) {
  return renderSupport(
    <Routes>
      <Route
        path='/settings/workflows/executions'
        element={
          <>
            <Link to='?workflow=tasks'>Switch</Link>
            <WorkflowExecutionsPage />
          </>
        }
      />
    </Routes>,
    {
      route,
      grants: { 'settings:support.workflows': ['read'] },
      api: api as never,
    },
  );
}

it('leaves another workflow’s rows behind as soon as the workflow changes', async () => {
  const never = new Promise(() => {});
  renderExecutions((call) => {
    if (call.path === 'workflows/tickets/executions')
      return { data: [execution], meta: { page: 1, pageSize: 20, total: 1 } };
    if (call.path === 'workflows/tasks/executions') return never;
    if (call.path === 'ticketOptions')
      return {
        data: { tags: [], substatuses: { pending: [], paused: [], done: [] } },
      };
    return apiError(404, 'NOT_HANDLED');
  }, '/settings/workflows/executions');
  expect(await screen.findByText(/Console shows a blank page/u)).toBeVisible();

  await userEvent.click(screen.getByRole('link', { name: 'Switch' }));

  await waitFor(() =>
    expect(screen.queryByText(/Console shows a blank page/u)).toBeNull(),
  );
  expect(screen.getByText(enUS.listFeedback.loading)).toBeVisible();
});

it('moves back from an execution page past the end', async () => {
  const pagesAsked: unknown[] = [];
  renderExecutions((call) => {
    if (call.path === 'workflows/tickets/executions') {
      pagesAsked.push(call.query?.page);
      return call.query?.page === '5'
        ? { data: [], meta: { page: 5, pageSize: 20, total: 1 } }
        : { data: [execution], meta: { page: 1, pageSize: 20, total: 1 } };
    }
    if (call.path === 'ticketOptions')
      return {
        data: { tags: [], substatuses: { pending: [], paused: [], done: [] } },
      };
    return apiError(404, 'NOT_HANDLED');
  }, '/settings/workflows/executions?page=5');

  expect(await screen.findByText(/Console shows a blank page/u)).toBeVisible();
  expect(pagesAsked).toEqual(['5', '1']);
  expect(screen.queryByText(/No executions yet/u)).toBeNull();
});

it('waits for delivery logs before saying there are none, through an aborted read', async () => {
  const reads: {
    resolve: (logs: never[]) => void;
    reject: (reason: Error) => void;
    signal: AbortSignal;
  }[] = [];
  const loadLogs = vi.fn(
    (signal: AbortSignal) =>
      new Promise<never[]>((resolve, reject) => {
        reads.push({ resolve, reject, signal });
      }),
  );
  renderSupport(<NotificationLogsView loadLogs={loadLogs as never} />, {
    route: '/',
    grants: {},
    api: () => apiError(404, 'NOT_HANDLED'),
  });
  const refresh = await screen.findByRole('button', { name: 'Refresh' });
  expect(screen.queryByText('Deliveries shown')).toBeNull();

  await userEvent.click(refresh);
  await waitFor(() => expect(reads.length).toBeGreaterThan(1));
  const aborted = reads.at(-2)!;
  expect(aborted.signal.aborted).toBe(true);
  aborted.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(screen.queryByText('No deliveries yet')).toBeNull();
  expect(screen.queryByText('Deliveries shown')).toBeNull();

  reads.at(-1)!.resolve([]);
  expect(await screen.findByText('No deliveries yet')).toBeVisible();
  expect(screen.getByText('Deliveries shown')).toBeVisible();
});
