import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import FeishuBindingPage from '../../client/pages/support/feishu/binding.js';
import FeishuPage from '../../client/pages/support/feishu/index.js';
import { TicketImPanel } from '../../client/pages/support/im-channel/ticket-panel.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

afterEach(cleanup);

const manager: Grants = { 'settings:support.feishu': ['read', 'update'] };
const reader: Grants = { 'settings:support.feishu': ['read'] };
const unset = {
  configured: false,
  appId: null,
  domain: 'feishu',
  enabled: false,
  botName: null,
  connection: { state: 'off', error: null },
};
const connected = {
  configured: true,
  appId: 'cli_1',
  domain: 'feishu',
  enabled: true,
  botName: 'Support Bot',
  connection: { state: 'connected', error: null },
};
const waitingGroup = {
  id: 'group-1',
  chatId: 'oc_1',
  name: '客户群',
  external: true,
  company: null,
  contact: null,
  waiting: 2,
  failed: 0,
  createdAt: '2026-11-06T10:00:00.000Z',
};

function Pages() {
  return (
    <Routes>
      <Route path='/settings/feishu' element={<FeishuPage />}>
        <Route path='groups/:groupId/binding' element={<FeishuBindingPage />} />
      </Route>
    </Routes>
  );
}

async function setup(
  grants: Grants,
  app: unknown,
  groups: unknown[],
  respond?: (call: ApiCall) => unknown,
  route = '/settings/feishu',
) {
  const api = vi.fn((call: ApiCall) => {
    const answer = respond?.(call);
    if (answer !== undefined) return answer;
    if (call.method === 'GET' && call.path === 'supportFeishu')
      return { data: app };
    if (call.method === 'GET' && call.path === 'supportFeishu/groups')
      return { data: groups, meta: { total: groups.length } };
    if (call.path === 'supportFeishu/companyOptions')
      return { data: [{ id: 'company-1', name: 'Acme' }], meta: { total: 1 } };
    if (call.path === 'supportFeishu/contactOptions')
      return { data: [{ id: 'contact-1', name: 'Fay' }], meta: { total: 1 } };
    return new Response(null, { status: 404 });
  });
  await renderSupport(<Pages />, { api, grants, route });
  return api;
}

it('asks for credentials before connecting, and sends them once', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, unset, [], (call) =>
    call.method === 'PUT' && call.path === 'supportFeishu'
      ? { data: connected }
      : undefined,
  );
  // The form is read-only until the permissions have loaded.
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(await screen.findByText('Enter the App ID')).toBeTruthy();
  expect(screen.getByText('Enter the App Secret')).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(false);

  await user.type(screen.getByLabelText(/App ID/), 'cli_1');
  await user.type(screen.getByLabelText(/App Secret/), 'the-secret');
  await user.click(screen.getByRole('button', { name: 'Save and connect' }));
  await waitFor(() =>
    expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(true),
  );
  expect(
    api.mock.calls.find(([call]) => call.method === 'PUT')![0].json,
  ).toEqual({
    appId: 'cli_1',
    appSecret: 'the-secret',
    domain: 'feishu',
    enabled: true,
  });
});

it('keeps a saved secret unless a new one is typed, and says when Feishu refuses', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, connected, [], (call) =>
    call.method === 'PUT'
      ? apiError(400, 'FEISHU_CREDENTIALS_REFUSED', {
          metadata: { code: '10014' },
        })
      : undefined,
  );
  expect(await screen.findByText('Connected')).toBeTruthy();
  expect(screen.getByText('Bot: Support Bot')).toBeTruthy();
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(
    await screen.findByText(/Feishu refused these credentials \(code 10014\)/),
  ).toBeTruthy();
  const put = api.mock.calls.find(([call]) => call.method === 'PUT')![0];
  expect(put.json).not.toHaveProperty('appSecret');
});

it('shows a group’s waiting messages, and only a manager may change anything', async () => {
  await setup(reader, connected, [waitingGroup]);
  expect(await screen.findByText('客户群')).toBeTruthy();
  expect(screen.getByText('External')).toBeTruthy();
  expect(screen.getByText('Not bound')).toBeTruthy();
  expect(screen.getByText('2 waiting for a binding')).toBeTruthy();
  expect(screen.getByLabelText(/App ID/)).toHaveProperty('disabled', true);
  expect(screen.queryByRole('button', { name: 'Save and connect' })).toBeNull();
  expect(screen.queryByRole('button', { name: '客户群' })).toBeNull();
});

it('binds a group: the company is required, the default contact is not', async () => {
  const user = userEvent.setup();
  const api = await setup(
    manager,
    connected,
    [waitingGroup],
    (call) =>
      call.method === 'PUT' &&
      call.path === 'supportFeishu/groups/group-1/binding'
        ? { data: { ...waitingGroup, waiting: 0 } }
        : undefined,
    '/settings/feishu/groups/group-1/binding',
  );
  const dialog = await screen.findByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Choose an active company')).toBeTruthy();
  // Each writer's tickets go under the contact they are: the default only stands in for the unnamed.
  expect(screen.queryByText('Choose a contact of this company')).toBeNull();
  expect(
    within(dialog).getByText(
      'Used only when the channel cannot say who wrote; may be left empty.',
    ),
  ).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(false);
});

it('closes after saving a changed binding without asking to discard it', async () => {
  const user = userEvent.setup();
  const bound = {
    ...waitingGroup,
    company: { id: 'company-1', name: 'Acme' },
    contact: null,
    waiting: 0,
  };
  const api = await setup(
    manager,
    connected,
    [bound],
    (call) =>
      call.method === 'PUT' &&
      call.path === 'supportFeishu/groups/group-1/binding'
        ? { data: { ...bound, contact: { id: 'contact-1', name: 'Fay' } } }
        : undefined,
    '/settings/feishu/groups/group-1/binding',
  );
  const dialog = await screen.findByRole('dialog');
  await user.click(
    within(dialog).getByRole('combobox', { name: 'Default contact' }),
  );
  await user.click(await screen.findByRole('option', { name: 'Fay' }));
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.queryByRole('alertdialog')).toBeNull();
  const put = api.mock.calls.find(([call]) => call.method === 'PUT')![0];
  expect(put.json).toEqual({ companyId: 'company-1', contactId: 'contact-1' });
});

it('sets what the bot says by itself, each text in the language picked, and turns the acknowledgement off', async () => {
  const user = userEvent.setup();
  const langs = [
    'zh-CN',
    'en-US',
    'zh-TW',
    'ja-JP',
    'es-ES',
    'pt-BR',
    'fr-FR',
    'de-DE',
    'vi-VN',
    'id-ID',
    'ko-KR',
    'ru-RU',
  ];
  const all = (text: string) =>
    Object.fromEntries(
      langs.map((language) => [language, `${text} ${language}`]),
    );
  const replies = {
    ackEnabled: true,
    texts: {
      ack: all('ack'),
      finished: all('finished'),
      unbound: all('unbound'),
      filesNotSent: all('files'),
    },
  };
  const api = await setup(manager, connected, [], (call) =>
    call.path === 'supportFeishu/autoReplies'
      ? {
          data:
            call.method === 'PUT'
              ? { ...replies, ...(call.json as object) }
              : replies,
        }
      : undefined,
  );
  expect(await screen.findByText('Automatic replies')).toBeTruthy();
  // A group's bot never tells anyone they are not yet recognised.
  expect(screen.queryByText('Not yet recognised')).toBeNull();
  expect(screen.getByText('Ticket finished')).toBeTruthy();
  await user.click(
    screen.getByRole('switch', { name: 'Confirm a new ticket in its thread' }),
  );
  await user.click(screen.getAllByRole('button', { name: 'Save' }).at(-1)!);
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'PUT' && call.path === 'supportFeishu/autoReplies',
      ),
    ).toBe(true),
  );
  const put = api.mock.calls.find(
    ([call]) =>
      call.method === 'PUT' && call.path === 'supportFeishu/autoReplies',
  )![0];
  expect(put.json).toMatchObject({ ackEnabled: false });
  expect((put.json as any).texts.ack['ja-JP']).toBe('ack ja-JP');
});

it('unbinds after confirming', async () => {
  const user = userEvent.setup();
  const bound = {
    ...waitingGroup,
    company: { id: 'company-1', name: 'Acme' },
    contact: { id: 'contact-1', name: 'Fay' },
    waiting: 0,
  };
  const api = await setup(manager, connected, [bound], (call) =>
    call.method === 'DELETE' ? new Response(null, { status: 204 }) : undefined,
  );
  await user.click(await screen.findByRole('button', { name: '客户群' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Unbind' }));
  const confirm = await screen.findByRole('alertdialog');
  expect(api.mock.calls.some(([call]) => call.method === 'DELETE')).toBe(false);
  await user.click(within(confirm).getByRole('button', { name: 'Unbind' }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'DELETE' &&
          call.path === 'supportFeishu/groups/group-1/binding',
      ),
    ).toBe(true),
  );
});

it('shows a reply that did not get through, and sends it again only for who may handle the ticket', async () => {
  const user = userEvent.setup();
  const answer = {
    group: { name: '客户群' },
    deliveries: [
      {
        id: 'delivery-1',
        kind: 'reply',
        state: 'failed',
        attempts: 5,
        error: '230002',
        createdAt: '2026-11-06T10:00:00.000Z',
        sentAt: null,
      },
      {
        id: 'delivery-2',
        kind: 'reply',
        state: 'sent',
        attempts: 1,
        error: null,
        createdAt: '2026-11-06T09:00:00.000Z',
        sentAt: '2026-11-06T09:00:01.000Z',
      },
    ],
  };
  const api = vi.fn((call: ApiCall) =>
    call.method === 'GET' && call.path === 'tickets/ticket-1/imThread'
      ? { data: answer }
      : call.path === 'tickets/ticket-1/imThread/deliveries/delivery-1/retry'
        ? new Response(null, { status: 204 })
        : new Response(null, { status: 404 }),
  );
  await renderSupport(
    <TicketImPanel
      ticketId='ticket-1'
      source='feishu'
      canHandle
      revision={0}
    />,
    { api, grants: {}, route: '/' },
  );
  // The group is named at the ticket's top; here only the send that needs another try.
  expect(await screen.findByText('Failed')).toBeTruthy();
  expect(screen.queryByText(/客户群/u)).toBeNull();
  // A sent reply needs no line of its own.
  expect(screen.queryByText('Sent')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Send again' }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'POST' &&
          call.path === 'tickets/ticket-1/imThread/deliveries/delivery-1/retry',
      ),
    ).toBe(true),
  );
  cleanup();
  await renderSupport(
    <TicketImPanel
      ticketId='ticket-1'
      source='feishu'
      canHandle={false}
      revision={0}
    />,
    { api, grants: {}, route: '/' },
  );
  expect(await screen.findByText('Failed')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Send again' })).toBeNull();
});
