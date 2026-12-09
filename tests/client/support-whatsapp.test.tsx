import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { ImReplyWindow } from '../../client/pages/support/im-channel/reply-window.js';
import { TemplateDialog } from '../../client/pages/support/whatsapp/template-dialog.js';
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
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(await screen.findByText('Enter the phone number ID')).toBeTruthy();
  expect(screen.getByText('Enter the access token')).toBeTruthy();
  expect(screen.getByText('Enter the app secret')).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(false);

  await user.type(screen.getByLabelText(/Phone number ID/), '1000');
  await user.type(screen.getByLabelText(/Access token/), 'token');
  await user.type(screen.getByLabelText(/App secret/), 'secret');
  await user.click(screen.getByRole('button', { name: 'Save and connect' }));
  await waitFor(() =>
    expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(true),
  );
  expect(
    api.mock.calls.find(([call]) => call.method === 'PUT')![0].json,
  ).toEqual({
    phoneNumberId: '1000',
    wabaId: '',
    accessToken: 'token',
    appSecret: 'secret',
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
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(
    await screen.findByText(/Meta refused this number or token \(http_401\)/),
  ).toBeTruthy();
  expect(
    api.mock.calls.find(([call]) => call.method === 'PUT')![0].json,
  ).not.toHaveProperty('accessToken');
});

it('says where the customers are, and shows nothing to change to someone who may only read', async () => {
  const api = await setup(reader, connected, [customer]);
  expect(
    await screen.findByText(
      'Managed under Support > Channels > WhatsApp: bind each to a company, remove one, or retry what failed.',
    ),
  ).toBeTruthy();
  expect(
    screen
      .getByRole('button', { name: 'Manage' })
      .closest('a')
      ?.getAttribute('href'),
  ).toMatch(/\/channel-groups\/whatsapp$/u);
  expect(screen.queryByText('Sam +447911123456')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save and connect' })).toBeNull();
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
  const api = vi.fn((call: ApiCall) =>
    call.path === 'tickets/ticket-1/imThread'
      ? answer(open)
      : new Response(null, { status: 404 }),
  );
  await renderSupport(
    <ImReplyWindow ticketId='ticket-1' source='whatsapp' revision={0} />,
    { api, grants: {}, route: '/' },
  );
  expect(await screen.findByText(/Replies reach them until/)).toBeTruthy();
  cleanup();
  open = false;
  const onShut = vi.fn();
  await renderSupport(
    <ImReplyWindow
      ticketId='ticket-1'
      source='whatsapp'
      revision={0}
      onShut={onShut}
    />,
    { api, grants: {}, route: '/' },
  );
  // Past the window nothing is said here: the reply box turns Reply off with WhatsApp's rule.
  await waitFor(() =>
    expect(onShut).toHaveBeenLastCalledWith(
      expect.stringContaining(
        'WhatsApp lets a business reply freely only within 24 hours',
      ),
    ),
  );
  expect(screen.queryByText(/reach them/)).toBeNull();
});

const usableTemplates = [
  {
    id: 't-1',
    name: 'order_update',
    language: 'en_US',
    variables: ['1', '2'],
    components: [{ type: 'BODY', text: 'Hi {{1}}, ticket {{2}}' }],
  },
];

async function panel(respond: (call: ApiCall) => unknown, onPosted = vi.fn()) {
  const api = vi.fn((call: ApiCall) => {
    if (call.path === 'tickets/ticket-1/imThread')
      return {
        data: {
          group: { name: 'Sam' },
          replyWindowUntil: '2026-11-07T10:00:00.000Z',
          replyWindowOpen: false,
          deliveries: [],
        },
      };
    return respond(call) ?? new Response(null, { status: 404 });
  });
  await renderSupport(
    <TemplateDialog ticketId='ticket-1' onSent={onPosted} />,
    { api, grants: {}, route: '/' },
  );
  return { api, onPosted };
}

it('sends a template from a ticket, asking for every variable and showing what the customer will read', async () => {
  const user = userEvent.setup();
  const { api, onPosted } = await panel((call) => {
    if (call.path === 'tickets/ticket-1/imThread/templates')
      return { data: usableTemplates, meta: { total: 1 } };
    if (call.path === 'tickets/ticket-1/entries')
      return { data: { entries: [{ id: 'e-1' }], ticket: { id: 'ticket-1' } } };
    return undefined;
  });
  await user.click(
    await screen.findByRole('button', { name: 'Send a template' }),
  );
  await user.click(await screen.findByRole('button', { name: 'Send' }));
  expect(await screen.findByText('Choose a template first')).toBeTruthy();
  await user.click(screen.getByRole('combobox', { name: 'Template' }));
  await user.click(
    await screen.findByRole('option', { name: 'order_update (en_US)' }),
  );
  expect(await screen.findByText('Hi {{1}}, ticket {{2}}')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findAllByText('Fill this in')).toHaveLength(2);
  expect(
    api.mock.calls.some(([call]) => call.path === 'tickets/ticket-1/entries'),
  ).toBe(false);

  await user.type(screen.getByRole('textbox', { name: '{{1}}' }), 'Sam');
  expect(screen.getAllByText('Fill this in')).toHaveLength(1);
  await user.type(screen.getByRole('textbox', { name: '{{2}}' }), 'T-9');
  expect(screen.queryByText('Fill this in')).toBeNull();
  expect(await screen.findByText('Hi Sam, ticket T-9')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(onPosted).toHaveBeenCalled());
  expect(
    api.mock.calls.find(
      ([call]) => call.path === 'tickets/ticket-1/entries',
    )![0].json,
  ).toEqual({
    type: 'reply',
    whatsappTemplate: { templateId: 't-1', values: { 1: 'Sam', 2: 'T-9' } },
  });
});

it('says plainly when no template can be used', async () => {
  const user = userEvent.setup();
  await panel((call) =>
    call.path === 'tickets/ticket-1/imThread/templates'
      ? { data: [], meta: { total: 0 } }
      : undefined,
  );
  await user.click(
    await screen.findByRole('button', { name: 'Send a template' }),
  );
  expect(await screen.findByText(/No template is usable/)).toBeTruthy();
});

it('hands a WhatsApp ticket’s reply box why Reply is off past the window, and says until when while it is open', async () => {
  const thread = (open: boolean) =>
    vi.fn(() => ({
      data: {
        group: null,
        replyWindowUntil: new Date(
          Date.now() + (open ? 1 : -1) * 60 * 60_000,
        ).toISOString(),
        replyWindowOpen: open,
        replyWindowHours: 24,
        deliveries: [],
      },
    }));
  // Past it, nothing above the reply box: Reply's place takes Send a template, with this as its hint.
  const onShut = vi.fn();
  await renderSupport(
    <ImReplyWindow
      ticketId='ticket-1'
      source='whatsapp'
      revision={0}
      onShut={onShut}
    />,
    { api: thread(false), grants: {}, route: '/' },
  );
  await waitFor(() =>
    expect(onShut).toHaveBeenLastCalledWith(
      enUS.tickets.composer.windowClosed.whatsapp.replace('{{hours}}', '24'),
    ),
  );
  expect(screen.queryByRole('button', { name: 'Send a template' })).toBeNull();
  expect(screen.queryByText(/reach them/u)).toBeNull();
  cleanup();
  await renderSupport(
    <ImReplyWindow ticketId='ticket-1' source='whatsapp' revision={0} />,
    { api: thread(true), grants: {}, route: '/' },
  );
  expect(await screen.findByText(/reach them until/u)).toBeTruthy();
  cleanup();
  // Another chat has no window: nothing.
  await renderSupport(
    <ImReplyWindow ticketId='ticket-1' source='slack' revision={0} />,
    { api: thread(true), grants: {}, route: '/' },
  );
  await waitFor(() => expect(screen.queryByText(/reach them/u)).toBeNull());
});

it('lists templates with why one cannot be sent, and syncs on request', async () => {
  const user = userEvent.setup();
  const api = await setup(
    manager,
    { ...connected, wabaId: '200', templatesSyncedAt: null },
    [],
    (call) => {
      if (call.path === 'supportWhatsapp/templates')
        return {
          data: [
            {
              id: 't-1',
              name: 'order_update',
              language: 'en_US',
              category: 'UTILITY',
              status: 'APPROVED',
              obstacle: null,
            },
            {
              id: 't-2',
              name: 'promo',
              language: 'en_US',
              category: 'MARKETING',
              status: 'APPROVED',
              obstacle: 'NOT_UTILITY',
            },
          ],
          meta: { total: 2 },
        };
      if (call.path === 'supportWhatsapp/templates/sync')
        return { data: connected };
      return undefined;
    },
  );
  expect(await screen.findByText('order_update')).toBeTruthy();
  expect(screen.getByText('Usable')).toBeTruthy();
  expect(screen.getByText('Not a utility template')).toBeTruthy();
  await user.click(await screen.findByRole('button', { name: 'Sync now' }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) => call.path === 'supportWhatsapp/templates/sync',
      ),
    ).toBe(true),
  );
});
