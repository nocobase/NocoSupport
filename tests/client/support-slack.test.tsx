import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { TicketImChannel } from '../../client/pages/support/im-channel/group-name.js';
import { ImReplyWindow } from '../../client/pages/support/im-channel/reply-window.js';
import { SLACK_MANIFEST } from '../../client/pages/support/setup-guides.js';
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
      <Route path='/settings/slack' element={<SlackPage />} />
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

it('sets the app up from one manifest pasted on Slack, with Socket Mode and every scope and event the bot needs', async () => {
  const manifest = JSON.parse(SLACK_MANIFEST) as {
    oauth_config: { scopes: { bot: string[] } };
    settings: {
      socket_mode_enabled: boolean;
      event_subscriptions: { bot_events: string[] };
    };
  };
  expect(manifest.settings.socket_mode_enabled).toBe(true);
  expect(manifest.oauth_config.scopes.bot.toSorted()).toEqual(
    [
      'app_mentions:read',
      'channels:history',
      'channels:read',
      'chat:write',
      'groups:history',
      'groups:read',
      'users:read',
      'files:read',
      'files:write',
    ].toSorted(),
  );
  expect(manifest.settings.event_subscriptions.bot_events.toSorted()).toEqual(
    [
      'app_mention',
      'message.channels',
      'message.groups',
      'channel_left',
      'group_left',
      'channel_archive',
      'group_archive',
      'channel_deleted',
      'group_deleted',
      'channel_rename',
      'group_rename',
    ].toSorted(),
  );

  // Not yet connected, the steps stand open with the manifest to copy, and the app-level token's one scope.
  await setup(manager, unset, []);
  expect(
    await screen.findByText((_, element) =>
      Boolean(
        element?.tagName === 'PRE' && element.textContent === SLACK_MANIFEST,
      ),
    ),
  ).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Copy the manifest' }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Copy connections:write' }),
  ).toBeInTheDocument();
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

it('only a manager may change the connection; the channels are on the group chats page', async () => {
  await setup(reader, connected, [channel]);
  expect(await screen.findByRole('button', { name: 'Manage' })).toBeTruthy();
  expect(screen.getByText('Channels')).toBeTruthy();
  expect(screen.queryByText('acme-support')).toBeNull();
  expect(screen.getByLabelText(/Bot Token/)).toHaveProperty('disabled', true);
  expect(screen.queryByRole('button', { name: 'Save and connect' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'acme-support' })).toBeNull();
});

it('names a ticket’s channel at its top, without a window above its reply box', async () => {
  const api = vi.fn((call: ApiCall) =>
    call.path === 'tickets/ticket-1/imThread'
      ? { data: { group: { name: 'acme-support' }, deliveries: [] } }
      : new Response(null, { status: 404 }),
  );
  await renderSupport(
    <>
      <TicketImChannel ticketId='ticket-1' source='slack' />
      <ImReplyWindow ticketId='ticket-1' source='slack' revision={0} />
    </>,
    { api, grants: {}, route: '/' },
  );
  // The mark alone, naming the channel's group under the pointer and to a screen reader.
  expect(
    await screen.findByRole('img', { name: /· acme-support$/u }),
  ).toBeTruthy();
  // Slack answers any time: nothing to say above the reply box.
  expect(screen.queryByText(/reach them/u)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Send a template' })).toBeNull();
});
