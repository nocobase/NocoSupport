import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { TicketImPanel } from '../../client/pages/support/im-channel/ticket-panel.js';
import WhatsappPage from '../../client/pages/support/whatsapp/index.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

afterEach(cleanup);

const manager: Grants = { 'settings:support.whatsapp': ['read', 'update'] };
const reader: Grants = { 'settings:support.whatsapp': ['read'] };
const unset = {
  configured: false,
  phoneNumberId: null,
  displayPhone: null,
  displayName: null,
  locale: 'en-US',
  enabled: false,
  lastWebhookAt: null,
  connection: { state: 'off', error: null },
};
const connected = {
  ...unset,
  configured: true,
  phoneNumberId: '1000',
  displayPhone: '+1 555 0100',
  enabled: true,
  connection: { state: 'connected', error: null },
};
const customer = {
  id: 'group-1',
  chatId: '447911123456',
  name: 'Sam +447911123456',
  external: false,
  company: null,
  contact: null,
  locale: 'en-US',
  waiting: 2,
  failed: 0,
  createdAt: '2026-11-06T10:00:00.000Z',
};

async function setup(
  grants: Grants,
  app: unknown,
  groups: unknown[],
  respond?: (call: ApiCall) => unknown,
) {
  const api = vi.fn((call: ApiCall) => {
    const answer = respond?.(call);
    if (answer !== undefined) return answer;
    if (call.method === 'GET' && call.path === 'supportWhatsapp')
      return { data: app };
    if (call.method === 'GET' && call.path === 'supportWhatsapp/groups')
      return { data: groups, meta: { total: groups.length } };
    if (call.method === 'GET' && call.path === 'supportWhatsapp/webhookSetup')
      return { data: { path: '/main/webhooks/whatsapp', verifyToken: 'vt-1' } };
    return new Response(null, { status: 404 });
  });
  await renderSupport(
    <Routes>
      <Route path='/settings/whatsapp' element={<WhatsappPage />} />
    </Routes>,
    { api, grants, route: '/settings/whatsapp' },
  );
  return api;
}

it('asks for the number and both tokens before saving, and sends what was typed', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, unset, [], (call) =>
    call.method === 'PUT' ? { data: connected } : undefined,
  );
  await user.click(await screen.findByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Enter the phone number ID')).toBeTruthy();
  expect(screen.getByText('Enter the access token')).toBeTruthy();
  expect(screen.getByText('Enter the app secret')).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(false);

  await user.type(screen.getByLabelText(/Phone number ID/), '1000');
  await user.type(screen.getByLabelText(/Access token/), 'token');
  await user.type(screen.getByLabelText(/App secret/), 'secret');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(true),
  );
  expect(
    api.mock.calls.find(([call]) => call.method === 'PUT')![0].json,
  ).toEqual({
    phoneNumberId: '1000',
    accessToken: 'token',
    appSecret: 'secret',
    locale: 'en-US',
    enabled: true,
  });
});

it('shows what to paste into Meta’s dashboard, and says when Meta refuses', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, connected, [customer], (call) =>
    call.method === 'PUT'
      ? apiError(400, 'WHATSAPP_CREDENTIALS_REFUSED', {
          metadata: { code: 'http_401' },
        })
      : undefined,
  );
  expect(await screen.findByDisplayValue('vt-1')).toBeTruthy();
  expect(screen.getByDisplayValue(/\/main\/webhooks\/whatsapp$/)).toBeTruthy();
  expect(screen.getByText('No delivery received yet')).toBeTruthy();
  await user.click(await screen.findByRole('button', { name: 'Save' }));
  expect(
    await screen.findByText(/Meta refused this number or token \(http_401\)/),
  ).toBeTruthy();
  expect(
    api.mock.calls.find(([call]) => call.method === 'PUT')![0].json,
  ).not.toHaveProperty('accessToken');
});

it('lists customers with what waits, and shows nothing to someone who may only read', async () => {
  const api = await setup(reader, connected, [customer]);
  expect(await screen.findByText('Sam +447911123456')).toBeTruthy();
  expect(screen.getByText('2 waiting for a binding')).toBeTruthy();
  // Internal and external mean nothing for one person's number.
  expect(screen.queryByText('Internal')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  expect(screen.queryByText('Webhook')).toBeNull();
  expect(
    api.mock.calls.some(
      ([call]) => call.path === 'supportWhatsapp/webhookSetup',
    ),
  ).toBe(false);
});

it('says on a ticket whether a reply can still reach the customer', async () => {
  const answer = (open: boolean) => ({
    data: {
      group: { name: 'Sam' },
      replyWindowUntil: '2026-11-07T10:00:00.000Z',
      replyWindowOpen: open,
      deliveries: [],
    },
  });
  let open = true;
  const api = vi.fn(() => answer(open));
  await renderSupport(
    <TicketImPanel
      ticketId='ticket-1'
      source='whatsapp'
      canHandle
      revision={0}
    />,
    { api, grants: {}, route: '/' },
  );
  expect(await screen.findByText(/Replies reach them until/)).toBeTruthy();
  cleanup();
  open = false;
  await renderSupport(
    <TicketImPanel
      ticketId='ticket-1'
      source='whatsapp'
      canHandle
      revision={0}
    />,
    { api, grants: {}, route: '/' },
  );
  expect(await screen.findByText(/Past the 24-hour window/)).toBeTruthy();
});
