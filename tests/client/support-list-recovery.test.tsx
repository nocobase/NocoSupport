import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import CompanyTicketsTab from '../../client/pages/support/companies/detail/tickets.js';
import { agent, apiError, renderSupport } from '../helpers/support-client.js';

const ticket = {
  id: 't-1',
  number: 1024,
  title: 'Console shows a blank page',
  status: 'open',
  substatus: {
    id: 's-new',
    key: 'new',
    name: null,
    status: 'open',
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
      grants: { 'resource:support.tickets': ['view'] },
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
