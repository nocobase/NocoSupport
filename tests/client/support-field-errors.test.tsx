import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { expect, test, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import CompanyPage from '../../client/pages/support/companies/detail/index.js';
import CompanyServicesTab from '../../client/pages/support/companies/detail/services.js';
import NewCompanyServicePage from '../../client/pages/support/company-services/new.js';
import { agent, apiError, renderSupport } from '../helpers/support-client.js';

const company = {
  id: 'c-1',
  name: 'Acme',
  type: 'direct',
  industry: null,
  country: null,
  state: null,
  city: null,
  ownerId: agent.id,
  owner: agent,
  status: 'active',
  updatedAt: '2026-10-01T08:00:00.000Z',
  address: null,
  website: null,
  employees: null,
  description: null,
  shareTickets: false,
  createdAt: '2026-09-01T08:00:00.000Z',
  version: 2,
  contactCount: null,
  serviceCount: 0,
  can: { edit: true, delete: true },
};

const fieldErrors = (dialog: HTMLElement) =>
  Array.from(
    dialog.querySelectorAll(
      '[data-form-feedback-error], [data-slot=field-error]',
    ),
    (element) => element.textContent,
  ).filter(Boolean);

test('a select error clears as soon as a value is picked', async () => {
  const api = vi.fn((call: { method: string; path: string }) => {
    if (call.method === 'GET' && call.path === 'companies/c-1')
      return { data: company };
    if (call.method === 'GET' && call.path === 'companies/c-1/services')
      return { data: [] };
    if (call.method === 'GET' && call.path === 'serviceOptions')
      return { data: [{ id: 's-1', name: 'Standard support' }] };
    return apiError(404, 'NOT_HANDLED');
  });
  await renderSupport(
    <Routes>
      <Route
        path='/companies'
        element={
          <Outlet context={{ reload: () => {}, afterDelete: () => {} }} />
        }
      >
        <Route path=':companyId' element={<CompanyPage />}>
          <Route path='services' element={<CompanyServicesTab />}>
            <Route path='new' element={<NewCompanyServicePage />} />
          </Route>
        </Route>
      </Route>
    </Routes>,
    {
      route: '/companies/c-1/services/new',
      grants: {
        'composite:support.companies': ['view'],
        'composite:support.companyServices': ['view', 'create'],
      },
      api,
    },
  );
  const dialog = await screen.findByRole('dialog', {
    name: enUS.companyServices.addTitle,
  });
  const add = within(dialog).getByRole('button', { name: enUS.actions.add });
  await waitFor(() => expect(add).toBeEnabled());
  await userEvent.click(add);
  await waitFor(() =>
    expect(fieldErrors(dialog)).toContain(
      enUS.companyServices.form.serviceRequired,
    ),
  );

  await userEvent.click(within(dialog).getByLabelText(/^Service/u));
  await userEvent.click(
    await screen.findByRole('option', { name: 'Standard support' }),
  );
  await waitFor(() =>
    expect(fieldErrors(dialog)).not.toContain(
      enUS.companyServices.form.serviceRequired,
    ),
  );
});
