import type { ApiCall } from '@nocobase/app-testing/client';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import CompanyContactsTab from '../../client/pages/support/companies/detail/contacts.js';
import CompanyPage from '../../client/pages/support/companies/detail/index.js';
import { agent, apiError, renderSupport } from '../helpers/support-client.js';

const company = {
  id: 'c-1',
  name: 'Acme Robotics',
  shortName: null,
  type: 'direct',
  industry: 'software',
  country: 'CN',
  state: '江苏省',
  city: '苏州市',
  ownerId: agent.id,
  owner: agent,
  status: 'active',
  updatedAt: '2026-10-01T08:00:00.000Z',
  address: '工业园区星湖街 328 号',
  website: null,
  employees: null,
  description: null,
  shareTickets: false,
  createdAt: '2026-09-01T08:00:00.000Z',
  version: 2,
  contactCount: 0,
  portalContactCount: 0,
  serviceCount: 0,
  can: { edit: true, delete: true },
};
const patches: unknown[] = [];
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'companies/c-1')
    return { data: company };
  if (call.method === 'PATCH') {
    patches.push(call.json);
    return { data: { ...company, ...(call.json as object), version: 3 } };
  }
  if (call.method === 'GET' && call.path === 'contacts')
    return { data: [], meta: { page: 1, pageSize: 100, total: 0 } };
  if (call.method === 'GET' && call.path === 'supportAssignees')
    return { data: [agent] };
  return apiError(404, 'NOT_HANDLED');
});
function Pages() {
  return (
    <Routes>
      <Route
        path='/companies'
        element={
          <Outlet
            context={{ reload: () => undefined, afterDelete: () => undefined }}
          />
        }
      >
        <Route path=':companyId' element={<CompanyPage />}>
          <Route path='contacts' element={<CompanyContactsTab />} />
        </Route>
      </Route>
    </Routes>
  );
}
// A value is never saved twice over: opening an editor and leaving it saves nothing (a corrupted address, the same
// text five times, was reported on the dev database).
it('opens the name and the location with their values, and leaving them unchanged saves nothing', async () => {
  await renderSupport(<Pages />, {
    route: '/companies/c-1/contacts',
    grants: {
      'composite:support.companies': ['view', 'edit'],
      'composite:support.contacts': ['view'],
    },
    api,
  });
  const card = await screen.findByRole('region', {
    name: enUS.companies.detail.card,
  });
  fireEvent.doubleClick(
    within(card).getByRole('button', { name: enUS.companies.fields.name }),
  );
  const box = within(card).getByRole('textbox', {
    name: enUS.companies.fields.name,
  });
  expect((box as HTMLTextAreaElement).value).toBe('Acme Robotics');
  // How much of the name's limit is used shows while it is edited, counted as in Chinese: thirteen letters are seven.
  expect(within(card).getByText('7 / 50')).toBeInTheDocument();
  await userEvent.click(document.body);
  expect(patches).toEqual([]);
  await userEvent.click(
    within(card).getByRole('button', { name: enUS.companies.fields.location }),
  );
  const addr = await screen.findByLabelText(enUS.companies.fields.address);
  expect((addr as HTMLTextAreaElement).value).toBe('工业园区星湖街 328 号');
  await userEvent.click(document.body);
  expect(patches).toEqual([]);
});
