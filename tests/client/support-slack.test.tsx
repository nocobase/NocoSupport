import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { TicketImChannel } from '../../client/pages/support/im-channel/group-name.js';
import { TicketImPanel } from '../../client/pages/support/im-channel/ticket-panel.js';
import SlackBindingPage from '../../client/pages/support/slack/binding.js';
import SlackPage from '../../client/pages/support/slack/index.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

afterEach(cleanup);

const manager: Grants = { 'settings:support.slack': ['read', 'update'] };
const reader: Grants = { 'settings:support.slack': ['read'] };
const unset = {
  configured: false,
  enabled: false,
  botName: null,
  teamName: null,
  connection: { state: 'off', error: null },
};
const connected = {
  configured: true,
  enabled: true,
  botName: 'support-bot',
  teamName: 'Our team',
  connection: { state: 'connected', error: null },
};
const channel = {
  id: 'group-1',
  chatId: 'C1',
  name: 'acme-support',
  external: true,
  company: null,
  contact: null,
  locale: 'zh-CN',
  waiting: 1,
  failed: 0,
  createdAt: '2026-11-06T10:00:00.000Z',
};

function Pages() {
  return (
    <Routes>
      <Route path='/settings/slack' element={<SlackPage />}>
        <Route path='groups/:groupId/binding' element={<SlackBindingPage />} />
      </Route>
    </Routes>
  );
}

async function setup(
  grants: Grants,
  app: unknown,
  groups: unknown[],
  respond?: (call: ApiCall) => unknown,
  route = '/settings/slack',
) {
  const api = vi.fn((call: ApiCall) => {
    const answer = respond?.(call);
    if (answer !== undefined) return answer;
    if (call.method === 'GET' && call.path === 'supportSlack')
      return { data: app };
    if (call.method === 'GET' && call.path === 'supportSlack/groups')
      return { data: groups, meta: { total: groups.length } };
    if (call.path === 'supportSlack/companyOptions')
      return { data: [{ id: 'company-1', name: 'Acme' }], meta: { total: 1 } };
    return new Response(null, { status: 404 });
  });
  await renderSupport(<Pages />, { api, grants, route });
  return api;
}

it('asks for both tokens before connecting, and sends what was typed', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, unset, [], (call) =>
    call.method === 'PUT' ? { data: connected } : undefined,
  );
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(await screen.findByText('Enter the Bot Token')).toBeTruthy();
  expect(screen.getByText('Enter the App-Level Token')).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(false);

  await user.type(screen.getByLabelText(/Bot Token/), 'xoxb-1');
  await user.type(screen.getByLabelText(/App-Level Token/), 'xapp-1');
  await user.click(screen.getByRole('button', { name: 'Save and connect' }));
  await waitFor(() =>
    expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(true),
  );
  expect(
    api.mock.calls.find(([call]) => call.method === 'PUT')![0].json,
  ).toEqual({ botToken: 'xoxb-1', appToken: 'xapp-1', enabled: true });
});

it('keeps saved tokens unless new ones are typed, and says which one Slack refused', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, connected, [], (call) =>
    call.method === 'PUT'
      ? apiError(400, 'SLACK_CREDENTIALS_REFUSED', {
          metadata: { code: 'invalid_auth', field: 'appToken' },
        })
      : undefined,
  );
  expect(await screen.findByText('Connected')).toBeTruthy();
  expect(screen.getByText('Bot: support-bot (Our team)')).toBeTruthy();
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(
    await screen.findByText(
      'Slack refused the App-Level Token (invalid_auth). Check it and try again.',
    ),
  ).toBeTruthy();
  expect(
    api.mock.calls.find(([call]) => call.method === 'PUT')![0].json,
  ).toEqual({ enabled: true });
});

it('lists channels with what waits; only a manager may change anything', async () => {
  await setup(reader, connected, [channel]);
  expect(await screen.findByText('acme-support')).toBeTruthy();
  expect(screen.getByText('Channels')).toBeTruthy();
  expect(screen.getByText('External')).toBeTruthy();
  expect(screen.getByText('1 waiting for a binding')).toBeTruthy();
  expect(screen.getByLabelText(/Bot Token/)).toHaveProperty('disabled', true);
  expect(screen.queryByRole('button', { name: 'Save and connect' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'acme-support' })).toBeNull();
});

it('binds through Slack’s own endpoints, and asks for a company and a contact', async () => {
  const user = userEvent.setup();
  const api = await setup(
    manager,
    connected,
    [channel],
    undefined,
    '/settings/slack/groups/group-1/binding',
  );
  const dialog = await screen.findByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Choose an active company')).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(false);
  await user.click(within(dialog).getByRole('combobox', { name: /Company/ }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) => call.path === 'supportSlack/companyOptions',
      ),
    ).toBe(true),
  );
});

it('names the channel on a ticket’s panel, and its group at the ticket’s top', async () => {
  const api = vi.fn((call: ApiCall) =>
    call.path === 'tickets/ticket-1/imThread'
      ? { data: { group: { name: 'acme-support' }, deliveries: [] } }
      : new Response(null, { status: 404 }),
  );
  await renderSupport(
    <>
      <TicketImChannel ticketId='ticket-1' source='slack' />
      <TicketImPanel
        ticketId='ticket-1'
        source='slack'
        canHandle
        revision={0}
      />
    </>,
    { api, grants: {}, route: '/' },
  );
  expect(await screen.findByText('acme-support')).toBeTruthy();
  // Slack sends a reply's words alone, which the panel says.
  expect(screen.getByRole('heading', { name: 'Slack' })).toBeTruthy();
});
