import type { ApiCall } from '@nocobase/app-testing/client';
import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { ConnectionNotificationsTab } from '../../client/components/connection-notifications-tab.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.connectionNotifications;

const connection = (
  platform: string,
  identity: Record<string, unknown>,
): ConnectionView => ({
  id: 'connection-1',
  platform,
  name: 'Bot',
  enabled: true,
  settings: {},
  identity,
  capabilities: ['notifications'],
  capabilityChecks: null,
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  secretsSet: [],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

const feishu = connection('feishu', {
  groups: [
    { id: 'oc_team', name: 'Support team' },
    { id: 'oc_quiet', name: 'Quiet group' },
  ],
});

/** What the delivery log answers for a target: its counts, and its failed deliveries when those are asked for. */
const counts: Record<
  string,
  { accepted: number; pending: number; failed: number; unknown: number }
> = {
  oc_team: { accepted: 4, pending: 0, failed: 2, unknown: 1 },
  oc_quiet: { accepted: 0, pending: 0, failed: 0, unknown: 0 },
  'connection-1': { accepted: 3, pending: 0, failed: 0, unknown: 0 },
};

async function setup(grants: Grants, view: ConnectionView = feishu) {
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'notifications/deliveries') {
      const q = String(call.query?.q);
      const found = counts[q] ?? {
        accepted: 0,
        pending: 0,
        failed: 0,
        unknown: 0,
      };
      const failedOnly = call.query?.status === 'failed';
      return {
        data: failedOnly
          ? [
              { delivery: { id: 'd1', createdAt: '2026-12-08T00:00:00.000Z' } },
              { delivery: { id: 'd2', createdAt: '2026-12-07T00:00:00.000Z' } },
            ]
          : found.accepted + found.failed + found.unknown > 0
            ? [
                {
                  delivery: { id: 'd0', createdAt: '2026-12-08T00:50:00.000Z' },
                },
              ]
            : [],
        meta: {
          statusCounts: {
            accepted: found.accepted,
            pending: found.pending,
            retrying: 0,
            failed: found.failed,
            unknown: found.unknown,
          },
        },
      };
    }
    if (call.method === 'POST' && call.path.endsWith('/retry'))
      return { data: { id: 'retried' } };
    if (
      call.method === 'GET' &&
      call.path === 'discord/connections/connection-1/channels'
    )
      return {
        data: [
          {
            serverId: 's1',
            serverName: 'Acme',
            channels: [{ id: 'connection-1', name: 'alerts' }],
          },
        ],
        meta: { total: 1 },
      };
    return new Response(null, { status: 404 });
  });
  await renderSupport(
    <ConnectionNotificationsTab connection={view} editable />,
    { route: '/settings/platform-connections/connection-1', grants, api },
  );
  return api;
}

it('lists the groups a Feishu bot posted to, with their counts and a link to each in the log', async () => {
  await setup({ 'settings:notification': ['read'] });
  const row = (await screen.findByText('Support team')).closest(
    'li',
  ) as HTMLElement;
  expect(within(row).getByText(`${copy.sent} 4`)).toBeInTheDocument();
  expect(within(row).getByText(`${copy.failed} 2`)).toBeInTheDocument();
  expect(within(row).getByText(`${copy.unknown} 1`)).toBeInTheDocument();
  expect(within(row).getByRole('button', { name: copy.log })).toHaveAttribute(
    'href',
    expect.stringContaining('/settings/notifications?tab=deliveries&q=oc_team'),
  );
  // A group nothing was posted to is left out; one who may only read the log has no retry.
  expect(screen.queryByText('Quiet group')).toBeNull();
  expect(within(row).queryByRole('button', { name: copy.retry })).toBeNull();
});

it('retries a target’s failed deliveries for one who may manage notifications', async () => {
  const api = await setup({ 'settings:notification': ['read', 'manage'] });
  const row = (await screen.findByText('Support team')).closest(
    'li',
  ) as HTMLElement;
  await userEvent.click(within(row).getByRole('button', { name: copy.retry }));
  expect(
    await screen.findByText(copy.retried_other.replace('{{count}}', '2')),
  ).toBeInTheDocument();
  const retried = api.mock.calls
    .map(([call]) => call)
    .filter((call) => call.method === 'POST');
  expect(retried.map((call) => call.path)).toEqual([
    'notifications/deliveries/d1/retry',
    'notifications/deliveries/d2/retry',
  ]);
  expect(retried[0].json).toEqual({ reason: copy.retryReason });
});

it('reads a Discord bot’s channels and a webhook’s own channel', async () => {
  await setup({ 'settings:notification': ['read'] }, connection('discord', {}));
  expect(await screen.findByText('#alerts · Acme')).toBeInTheDocument();
  cleanup();

  await setup(
    { 'settings:notification': ['read'] },
    connection('discord-webhook', { channelName: 'general' }),
  );
  expect(await screen.findByText('#general')).toBeInTheDocument();
});

it('says the log needs its own access, and asks nothing, without it', async () => {
  const api = await setup({});
  expect(await screen.findByText(copy.noAccess)).toBeInTheDocument();
  expect(
    api.mock.calls.some(([call]) => call.path === 'notifications/deliveries'),
  ).toBe(false);
});
