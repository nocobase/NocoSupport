import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import ApiClientsPage from '../../client/pages/support/api-clients/index.js';
import NewApiClientPage from '../../client/pages/support/api-clients/new.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

const client = {
  id: 'client-1',
  name: 'Acme ERP',
  company: { id: 'company-1', name: 'Acme' },
  keyStart: 'YWeEZQ',
  lastUsedAt: null,
  createdAt: '2026-11-05T10:00:00.000Z',
  revokedAt: null,
};
const manager: Grants = { 'settings:support.apiClients': ['read', 'update'] };
const reader: Grants = { 'settings:support.apiClients': ['read'] };

function Pages() {
  return (
    <Routes>
      <Route path='/settings/api-access' element={<ApiClientsPage />}>
        <Route path='new' element={<NewApiClientPage />} />
      </Route>
    </Routes>
  );
}

async function setup(
  grants: Grants,
  rows: unknown[],
  respond?: (call: ApiCall) => unknown,
) {
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'supportApiClients')
      return { data: rows, meta: { total: rows.length } };
    if (
      call.method === 'GET' &&
      call.path === 'supportApiClients/companyOptions'
    )
      return { data: [{ id: 'company-1', name: 'Acme' }], meta: { total: 1 } };
    const answer = respond?.(call);
    return answer ?? new Response(null, { status: 404 });
  });
  await renderSupport(<Pages />, {
    api,
    grants,
    route: '/settings/api-access',
  });
  return api;
}

it('lists access by its key’s first characters; only a manager may change it', async () => {
  await setup(reader, [client]);
  expect(await screen.findByText('Acme ERP')).toBeTruthy();
  expect(screen.getByText('YWeEZQ…')).toBeTruthy();
  expect(screen.getByText('Never used')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Regenerate' })).toBeNull();
  expect(screen.queryByRole('link', { name: /Add access/ })).toBeNull();
});

it('shows a new key once and asks before regenerating', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, [client], (call) =>
    call.method === 'POST' && call.path === 'supportApiClients/client-1/rotate'
      ? { data: { client, secret: 'the-new-secret' } }
      : undefined,
  );
  await user.click(await screen.findByRole('button', { name: 'Regenerate' }));
  const confirm = await screen.findByRole('alertdialog');
  expect(
    api.mock.calls.some(
      ([call]) => call.path === 'supportApiClients/client-1/rotate',
    ),
  ).toBe(false);
  await user.click(within(confirm).getByRole('button', { name: 'Regenerate' }));
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByRole('textbox')).toHaveProperty(
    'value',
    'the-new-secret',
  );
  await user.click(
    within(dialog).getByRole('button', { name: 'I have saved it' }),
  );
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.queryByDisplayValue('the-new-secret')).toBeNull();
});

it('revokes after confirming, and revoked access offers nothing more', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, [client], (call) =>
    call.method === 'DELETE' && call.path === 'supportApiClients/client-1'
      ? new Response(null, { status: 204 })
      : undefined,
  );
  await user.click(await screen.findByRole('button', { name: 'Revoke' }));
  const confirm = await screen.findByRole('alertdialog');
  await user.click(within(confirm).getByRole('button', { name: 'Revoke' }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'DELETE' &&
          call.path === 'supportApiClients/client-1',
      ),
    ).toBe(true),
  );
  cleanup();
  await setup(manager, [{ ...client, revokedAt: '2026-11-05T11:00:00.000Z' }]);
  expect(await screen.findByText('Revoked')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Regenerate' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Revoke' })).toBeNull();
});

it('refuses a new access without a name and a company', async () => {
  const user = userEvent.setup();
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'supportApiClients')
      return { data: [], meta: { total: 0 } };
    return new Response(null, { status: 404 });
  });
  await renderSupport(<Pages />, {
    api,
    grants: manager,
    route: '/settings/api-access/new',
  });
  await user.click(await screen.findByRole('button', { name: 'Create' }));
  expect(await screen.findByText('Enter the name of the system')).toBeTruthy();
  expect(screen.getByText('Choose an active company')).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'POST')).toBe(false);
});
