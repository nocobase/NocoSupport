import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import TeamsPage from '../../client/pages/support/teams/index.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

afterEach(cleanup);

const APP = '11111111-1111-1111-1111-111111111111';
const TENANT = '22222222-2222-2222-2222-222222222222';
const manager: Grants = { 'settings:support.teams': ['read', 'update'] };
const reader: Grants = { 'settings:support.teams': ['read'] };
const unset = {
  configured: false,
  enabled: false,
  appId: null,
  tenantId: null,
  multiTenant: false,
  fileConsent: 'notGranted',
  lastActivityAt: null,
  messagingPath: '/main/webhooks/teams',
  packagePath: '/main/api/supportTeams/appPackage',
  connection: { state: 'off', error: null },
};
const connected = {
  ...unset,
  configured: true,
  enabled: true,
  appId: APP,
  tenantId: TENANT,
  connection: { state: 'connected', error: null },
};
const channel = {
  id: 'group-1',
  chatId: 'C1',
  name: 'Acme team / support',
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
      <Route path='/settings/teams' element={<TeamsPage />} />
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
    if (call.method === 'GET' && call.path === 'supportTeams')
      return { data: app };
    if (call.method === 'GET' && call.path === 'supportTeams/groups')
      return { data: groups, meta: { total: groups.length } };
    return new Response(null, { status: 404 });
  });
  await renderSupport(<Pages />, { api, grants, route: '/settings/teams' });
  return api;
}

const putOf = (api: Awaited<ReturnType<typeof setup>>) =>
  api.mock.calls.find(([call]) => call.method === 'PUT')?.[0].json;

it('asks for well-formed IDs and the secret, and sends what was typed', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, unset, [], (call) =>
    call.method === 'PUT' ? { data: connected } : undefined,
  );
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(await screen.findByText('Enter the client secret')).toBeTruthy();
  expect(screen.getAllByText(/This is a GUID/)).toHaveLength(2);
  expect(putOf(api)).toBeUndefined();
  // Nothing to do on Microsoft's side until it is connected.
  expect(screen.queryByText('Messaging endpoint')).toBeNull();

  await user.type(screen.getByLabelText(/Microsoft App ID/), APP);
  await user.type(screen.getByLabelText(/Client secret/), 'secret-1');
  await user.type(screen.getByLabelText(/Tenant ID/), TENANT);
  await user.click(screen.getByRole('button', { name: 'Save and connect' }));
  await waitFor(() => expect(putOf(api)).toBeDefined());
  expect(putOf(api)).toEqual({
    appId: APP,
    appSecret: 'secret-1',
    tenantId: TENANT,
    multiTenant: false,
    enabled: true,
  });
});

it('keeps the saved secret, shows the way to finish on Microsoft’s side, and says what Microsoft refused', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, connected, [], (call) =>
    call.method === 'PUT'
      ? apiError(400, 'TEAMS_CREDENTIALS_REFUSED', {
          metadata: { code: 'AADSTS7000215' },
        })
      : undefined,
  );
  expect(await screen.findByText('Connected')).toBeTruthy();
  expect(screen.getByText('Messaging endpoint')).toBeTruthy();
  expect(screen.getByText('Nothing received from Microsoft yet')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Download the app package' }),
  ).toBeTruthy();
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(
    await screen.findByText(
      'Microsoft refused this sign-in (AADSTS7000215). Check the ID, secret and tenant.',
    ),
  ).toBeTruthy();
  expect(putOf(api)).toEqual({
    appId: APP,
    tenantId: TENANT,
    multiTenant: false,
    enabled: true,
  });
});

it('a reader changes nothing; the channels are on the group chats page', async () => {
  await setup(reader, connected, [channel]);
  expect(await screen.findByRole('button', { name: 'Manage' })).toBeTruthy();
  expect(screen.queryByText('Acme team / support')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save and connect' })).toBeNull();
});

it('distinguishes tenant consent from verified site access', async () => {
  await setup(manager, { ...connected, fileConsent: 'consented' }, []);
  expect(
    await screen.findByText(
      'Tenant consent found; site access still needs verification',
    ),
  ).toBeVisible();
  expect(
    screen.getByText(/Sites.Selected consent, a write grant/),
  ).toBeVisible();
});
