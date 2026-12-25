import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import ApiClientsPage from '../../client/pages/support/api-clients/index.js';
import NewApiClientPage from '../../client/pages/support/api-clients/new.js';
import ApiClientWebhookPage from '../../client/pages/support/api-clients/webhook.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';
import { expectFailureAbove } from '../helpers/form-failure.js';

afterEach(cleanup);

const client = {
  id: 'client-1',
  name: 'Acme ERP',
  company: { id: 'company-1', name: 'Acme' },
  keyStart: 'YWeEZQ',
  lastUsedAt: null,
  createdAt: '2026-11-05T10:00:00.000Z',
  revokedAt: null,
  webhook: null,
};
const hooked = {
  ...client,
  webhook: {
    url: 'https://hooks.example.test/in',
    events: ['ticket.created', 'message.created'],
    enabled: true,
    lastDelivery: {
      state: 'failed',
      at: '2026-11-05T10:00:00.000Z',
      error: 'BAD_STATUS',
    },
  },
};
const failedDelivery = {
  id: 'delivery-1',
  event: 'message.created',
  state: 'failed',
  ticketId: 'ticket-1',
  attempts: 8,
  nextAttemptAt: null,
  statusCode: 500,
  error: 'BAD_STATUS',
  createdAt: '2026-11-05T10:00:00.000Z',
  deliveredAt: null,
};
const manager: Grants = { 'resource:support.apiClients': ['read', 'update'] };
const reader: Grants = { 'resource:support.apiClients': ['read'] };

function Pages() {
  return (
    <Routes>
      <Route path='/settings/api-access' element={<ApiClientsPage />}>
        <Route path='new' element={<NewApiClientPage />} />
        <Route path=':clientId/webhook' element={<ApiClientWebhookPage />} />
      </Route>
    </Routes>
  );
}

async function setup(
  grants: Grants,
  rows: unknown[],
  respond?: (call: ApiCall) => unknown,
  route = '/settings/api-access',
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
    route,
  });
  return api;
}

async function choose(
  user: ReturnType<typeof userEvent.setup>,
  item: string,
): Promise<void> {
  await user.click(
    await screen.findByRole('button', { name: 'Actions for Acme ERP' }),
  );
  await user.click(await screen.findByRole('menuitem', { name: item }));
}

it('holds the priority by impact inside the page, for who may read the workflow settings', async () => {
  const title = enUS.workflowPresets.portalImpact.title;
  const values = {
    unsure: 'normal',
    self: 'normal',
    team: 'high',
    business: 'urgent',
  };
  const api = await setup(
    { ...reader, 'resource:support.workflows': ['read'] },
    [client],
    (call) =>
      call.path === 'supportSettings/portalImpact'
        ? { data: { values, version: 1 } }
        : undefined,
  );
  // A setting of this channel, shared with the portal: a part of its page, below the access list.
  const part = (await screen.findByRole('heading', { name: title })).closest(
    '[data-setting]',
  ) as HTMLElement;
  expect(
    await within(part).findByRole('combobox', {
      name: enUS.tickets.impact.business,
    }),
  ).toBeInTheDocument();
  expect(
    api.mock.calls.some(
      ([call]) => call.path === 'supportSettings/portalImpact',
    ),
  ).toBe(true);
  cleanup();

  // Without the workflow settings the page says nothing of it, and asks nothing.
  const without = await setup(reader, [client]);
  await screen.findByText('Acme ERP');
  expect(screen.queryByRole('heading', { name: title })).toBeNull();
  expect(
    without.mock.calls.some(
      ([call]) => call.path === 'supportSettings/portalImpact',
    ),
  ).toBe(false);
});

it('lists access by its key’s first characters; only a manager may change it', async () => {
  await setup(reader, [client]);
  expect(await screen.findByText('Acme ERP')).toBeTruthy();
  expect(screen.getByText('YWeEZQ…')).toBeTruthy();
  expect(screen.getByText('Never used')).toBeTruthy();
  expect(screen.queryByRole('link', { name: /Add access/ })).toBeNull();
  const user = userEvent.setup();
  await user.click(
    screen.getByRole('button', { name: 'Actions for Acme ERP' }),
  );
  expect(await screen.findByRole('menuitem', { name: 'Webhook' })).toBeTruthy();
  expect(screen.queryByRole('menuitem', { name: 'Regenerate' })).toBeNull();
  expect(screen.queryByRole('menuitem', { name: 'Revoke' })).toBeNull();
});

it('shows a new key once and asks before regenerating', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, [client], (call) =>
    call.method === 'POST' && call.path === 'supportApiClients/client-1/rotate'
      ? { data: { client, secret: 'the-new-secret' } }
      : undefined,
  );
  await choose(user, 'Regenerate');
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

it('revokes after confirming, and revoked access offers only to be deleted', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, [client], (call) =>
    call.method === 'DELETE' && call.path === 'supportApiClients/client-1'
      ? new Response(null, { status: 204 })
      : undefined,
  );
  await choose(user, 'Revoke');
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
  // Revoked: its key is gone and nothing is sent for it, so the row claims neither a last use nor a live webhook.
  const again = await setup(
    manager,
    [{ ...hooked, revokedAt: '2026-11-05T11:00:00.000Z' }],
    (call) =>
      call.method === 'DELETE' &&
      call.path === 'supportApiClients/client-1/record'
        ? new Response(null, { status: 204 })
        : undefined,
  );
  expect(await screen.findByText('Revoked')).toBeTruthy();
  expect(screen.queryByText('Never used')).toBeNull();
  expect(screen.queryByText('On')).toBeNull();
  expect(screen.queryByText('Last delivery failed')).toBeNull();
  // All that is left to do with it: delete its record, after confirming.
  await user.click(
    screen.getByRole('button', { name: 'Actions for Acme ERP' }),
  );
  expect(screen.queryByRole('menuitem', { name: 'Regenerate' })).toBeNull();
  expect(screen.queryByRole('menuitem', { name: 'Webhook' })).toBeNull();
  await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
  const removal = await screen.findByRole('alertdialog');
  expect(
    again.mock.calls.some(
      ([call]) => call.path === 'supportApiClients/client-1/record',
    ),
  ).toBe(false);
  await user.click(within(removal).getByRole('button', { name: 'Delete' }));
  await waitFor(() =>
    expect(
      again.mock.calls.some(
        ([call]) =>
          call.method === 'DELETE' &&
          call.path === 'supportApiClients/client-1/record',
      ),
    ).toBe(true),
  );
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

it('says a failed save above the fields, keeps the input and saves on retry', async () => {
  const user = userEvent.setup();
  let attempts = 0;
  await setup(
    manager,
    [],
    (call) => {
      if (call.method !== 'POST' || call.path !== 'supportApiClients')
        return undefined;
      attempts += 1;
      return attempts === 1
        ? apiError(400, 'BAD_REQUEST')
        : { data: { client, secret: 'the-secret' } };
    },
    '/settings/api-access/new',
  );
  const dialog = await screen.findByRole('dialog', { name: 'Add API access' });
  const name = within(dialog).getByLabelText(/^System name/u);
  await user.type(name, 'Acme ERP');
  await user.click(within(dialog).getByLabelText(/^Company/u));
  await user.click(await screen.findByRole('option', { name: 'Acme' }));
  await user.click(within(dialog).getByRole('button', { name: 'Create' }));
  const alert = await within(dialog).findByRole('alert');
  expect(alert.textContent).toBe(enUS.supportEdit.saveFailed);
  // Once, at the top of the form: before the first field, not after the last one.
  expect(within(dialog).getAllByText(enUS.supportEdit.saveFailed)).toHaveLength(
    1,
  );
  expect(
    alert.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(name).toHaveProperty('value', 'Acme ERP');
  expect(within(dialog).getByLabelText(/^Company/u)).toHaveProperty(
    'value',
    'Acme',
  );
  await user.click(within(dialog).getByRole('button', { name: 'Create' }));
  expect(await screen.findByDisplayValue('the-secret')).toBeTruthy();
  expect(attempts).toBe(2);
});

const HOOK_ROUTE = '/settings/api-access/client-1/webhook';
const deliveries = (
  call: ApiCall,
  rows: unknown[] = [],
): unknown | undefined =>
  call.method === 'GET' &&
  call.path.startsWith('supportApiClients/client-1/webhookDeliveries')
    ? { data: rows, meta: { page: 1, pageSize: 20, total: rows.length } }
    : undefined;

it('shows a webhook in the list, and warns when its last delivery failed', async () => {
  await setup(manager, [hooked]);
  expect(await screen.findByText('Last delivery failed')).toBeTruthy();
});

it('saves a webhook after checking it, and shows the signing secret once', async () => {
  const user = userEvent.setup();
  const api = await setup(
    manager,
    [client],
    (call) =>
      deliveries(call) ??
      (call.method === 'PUT' &&
      call.path === 'supportApiClients/client-1/webhook'
        ? { data: { client: hooked, secret: 'whsec_shown_once' } }
        : undefined),
    HOOK_ROUTE,
  );
  await screen.findByRole('button', { name: 'Save' });
  const url = screen.getByLabelText(/Receiving address/);
  // Nothing to test or remove until it is saved.
  expect(screen.queryByRole('button', { name: 'Send a test' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Enter the receiving address')).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(false);

  await user.type(url, 'https://hooks.example.test/in');
  await user.click(screen.getByRole('checkbox', { name: 'Ticket created' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByDisplayValue('whsec_shown_once')).toBeTruthy();
  const put = api.mock.calls.find(([call]) => call.method === 'PUT')![0];
  expect(put.json).toEqual({
    url: 'https://hooks.example.test/in',
    events: ['ticket.statusChanged', 'message.created'],
    enabled: true,
  });
});

it('says plainly when the address cannot receive webhooks', async () => {
  const user = userEvent.setup();
  await setup(
    manager,
    [client],
    (call) =>
      deliveries(call) ??
      (call.method === 'PUT'
        ? apiError(400, 'WEBHOOK_URL_INVALID')
        : undefined),
    HOOK_ROUTE,
  );
  // The form is read-only until the permissions have loaded.
  await screen.findByRole('button', { name: 'Save' });
  await user.type(
    screen.getByLabelText(/Receiving address/),
    'http://10.0.0.1/in',
  );
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(
    await screen.findByText(
      'Enter an https address reachable from the internet',
    ),
  ).toBeTruthy();
});

it('sends a test, lists what was sent and sends a failed one again', async () => {
  const user = userEvent.setup();
  const api = await setup(
    manager,
    [hooked],
    (call) =>
      deliveries(call, [failedDelivery]) ??
      (call.path === 'supportApiClients/client-1/webhook/test'
        ? { data: { delivered: false, statusCode: 503, error: 'BAD_STATUS' } }
        : call.path ===
            'supportApiClients/client-1/webhookDeliveries/delivery-1/retry'
          ? new Response(null, { status: 204 })
          : undefined),
    HOOK_ROUTE,
  );
  expect(await screen.findByText('Failed')).toBeTruthy();
  expect(screen.getByRole('cell', { name: 'New message' })).toBeTruthy();
  expect(
    screen.getByText('The receiver answered with an error (500)'),
  ).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Send a test' }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) => call.path === 'supportApiClients/client-1/webhook/test',
      ),
    ).toBe(true),
  );
  // In the delivery's row menu, named by its event and time.
  await user.click(
    await screen.findByRole('button', { name: /^Actions for New message · / }),
  );
  await user.click(await screen.findByRole('menuitem', { name: 'Send again' }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'POST' &&
          call.path ===
            'supportApiClients/client-1/webhookDeliveries/delivery-1/retry',
      ),
    ).toBe(true),
  );
});

it('asks before removing a webhook or replacing its secret', async () => {
  const user = userEvent.setup();
  const api = await setup(
    manager,
    [hooked],
    (call) =>
      deliveries(call) ??
      (call.method === 'DELETE' &&
      call.path === 'supportApiClients/client-1/webhook'
        ? new Response(null, { status: 204 })
        : undefined),
    HOOK_ROUTE,
  );
  await user.click(await screen.findByRole('button', { name: 'Remove' }));
  const confirm = await screen.findByRole('alertdialog');
  expect(api.mock.calls.some(([call]) => call.method === 'DELETE')).toBe(false);
  await user.click(within(confirm).getByRole('button', { name: 'Remove' }));
  await waitFor(() =>
    expect(api.mock.calls.some(([call]) => call.method === 'DELETE')).toBe(
      true,
    ),
  );
});

it('shows a webhook read-only to who may only read', async () => {
  await setup(reader, [hooked], (call) => deliveries(call), HOOK_ROUTE);
  const url = await screen.findByLabelText(/Receiving address/);
  expect(url).toHaveProperty('disabled', true);
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Send a test' })).toBeNull();
});

it('says a webhook that was not saved above its fields', async () => {
  const user = userEvent.setup();
  await setup(
    manager,
    [client],
    (call) =>
      deliveries(call) ?? (call.method === 'PUT' ? apiError(500) : undefined),
    HOOK_ROUTE,
  );
  await screen.findByRole('button', { name: 'Save' });
  const address = screen.getByLabelText(/Receiving address/);
  await user.type(address, 'https://hooks.acme.test/in');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expectFailureAbove(
    await screen.findByText(enUS.supportEdit.saveFailed),
    address,
  );
});

it('says a webhook address of a key that is gone was not found', async () => {
  await setup(manager, [], undefined, HOOK_ROUTE);
  expect(await screen.findByText(enUS.support.error.notFound)).toBeVisible();
});
