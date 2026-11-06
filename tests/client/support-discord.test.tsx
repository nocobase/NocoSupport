import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import DiscordBindingPage from '../../client/pages/support/discord/binding.js';
import DiscordPage from '../../client/pages/support/discord/index.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

afterEach(cleanup);

const ROLE = '100000000000000005';
const manager: Grants = { 'settings:support.discord': ['read', 'update'] };
const reader: Grants = { 'settings:support.discord': ['read'] };
const unset = {
  configured: false,
  enabled: false,
  botName: null,
  staffRoleIds: [],
  inviteUrl: null,
  connection: { state: 'off', error: null },
};
const connected = {
  configured: true,
  enabled: true,
  botName: 'Support',
  staffRoleIds: [ROLE],
  inviteUrl: 'https://discord.com/oauth2/authorize?client_id=1&scope=bot',
  connection: { state: 'connected', error: null },
};
const channel = {
  id: 'group-1',
  chatId: 'C1',
  name: 'Acme #support',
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
      <Route path='/settings/discord' element={<DiscordPage />}>
        <Route
          path='groups/:groupId/binding'
          element={<DiscordBindingPage />}
        />
      </Route>
    </Routes>
  );
}

async function setup(
  grants: Grants,
  app: unknown,
  groups: unknown[],
  respond?: (call: ApiCall) => unknown,
) {
  const api = vi.fn((call: ApiCall) => {
    const answer = respond?.(call);
    if (answer !== undefined) return answer;
    if (call.method === 'GET' && call.path === 'supportDiscord')
      return { data: app };
    if (call.method === 'GET' && call.path === 'supportDiscord/groups')
      return { data: groups, meta: { total: groups.length } };
    return new Response(null, { status: 404 });
  });
  await renderSupport(<Pages />, { api, grants, route: '/settings/discord' });
  return api;
}

const putOf = (api: Awaited<ReturnType<typeof setup>>) =>
  api.mock.calls.find(([call]) => call.method === 'PUT')?.[0].json;

it('asks for the token and well-formed role IDs, and sends what was typed', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, unset, [], (call) =>
    call.method === 'PUT' ? { data: connected } : undefined,
  );
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(await screen.findByText('Enter the bot token')).toBeTruthy();
  expect(putOf(api)).toBeUndefined();

  await user.type(screen.getByLabelText(/Bot token/), 'token-1');
  const roles = screen.getByLabelText('Roles your colleagues hold');
  await user.type(roles, 'staff');
  await user.click(screen.getByRole('button', { name: 'Save and connect' }));
  expect(await screen.findByText('A role ID is 17 to 20 digits')).toBeTruthy();
  expect(putOf(api)).toBeUndefined();

  await user.clear(roles);
  await user.type(roles, `${ROLE}, 100000000000000006`);
  await user.click(screen.getByRole('button', { name: 'Save and connect' }));
  await waitFor(() => expect(putOf(api)).toBeDefined());
  expect(putOf(api)).toEqual({
    botToken: 'token-1',
    staffRoleIds: [ROLE, '100000000000000006'],
    enabled: true,
  });
});

it('keeps the saved token, shows the invite link, and says what to do when the intent is off', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, connected, [], (call) =>
    call.method === 'PUT' ? apiError(400, 'DISCORD_INTENT_MISSING') : undefined,
  );
  expect(await screen.findByText('Connected')).toBeTruthy();
  expect(screen.getByText('Bot: Support')).toBeTruthy();
  expect(screen.getByText('Invite link')).toBeTruthy();
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(
    await screen.findByText(/Turn on the Message Content intent/),
  ).toBeTruthy();
  expect(putOf(api)).toEqual({ staffRoleIds: [ROLE], enabled: true });
});

it('says with what code Discord refused the token', async () => {
  const user = userEvent.setup();
  await setup(manager, connected, [], (call) =>
    call.method === 'PUT'
      ? apiError(400, 'DISCORD_TOKEN_REFUSED', { metadata: { code: '0' } })
      : undefined,
  );
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(
    await screen.findByText(
      'Discord refused the token (0). Check it and try again.',
    ),
  ).toBeTruthy();
});

it('lists channels with what waits, without calling them internal or external; a reader changes nothing', async () => {
  await setup(reader, connected, [channel]);
  expect(await screen.findByText('Acme #support')).toBeTruthy();
  expect(screen.getByText('Channels')).toBeTruthy();
  expect(screen.queryByText('External')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save and connect' })).toBeNull();
});
