import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import {
  DocumentSourcesCard,
  NotificationRulesCard,
} from '../../client/pages/support/connections/cards.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.integrations;

/** The push rules the card counts: two enabled, one off. */
const pushRule = (platform: string, enabled: boolean) => ({
  id: `${platform}-${String(enabled)}`,
  event: 'ticketCreated',
  connectionId: platform,
  channelId: null,
  delayMinutes: null,
  enabled,
  connection: {
    id: platform,
    platform,
    name: platform,
    account: null,
    channelName: null,
    enabled: true,
    usable: true,
  },
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

// Support's cards in the Connections page's notifications and agent-read groups (`client/service-provider.ts`); the
// page, its groups and the platforms' cards are the Connections plugin's, tested there.
async function setup(
  grants: Grants,
  rules: readonly ReturnType<typeof pushRule>[] = [
    pushRule('discord', true),
    pushRule('discord-webhook', true),
    pushRule('feishu', false),
  ],
) {
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'knowledgeSources')
      return { data: [{ enabled: true }, { enabled: false }] };
    if (call.method === 'GET' && call.path === 'channelNotificationRules')
      return { data: rules };
    return new Response(null, { status: 404 });
  });
  await renderSupport(
    <Routes>
      <Route
        path='/settings/connections'
        element={
          <ul>
            <NotificationRulesCard />
            <DocumentSourcesCard />
          </ul>
        }
      />
      <Route path='*' element={null} />
    </Routes>,
    { route: '/settings/connections', grants, api },
  );
  return api;
}

const cardOf = async (title: string) =>
  (await screen.findByText(title)).closest('li') as HTMLElement;

it('counts the enabled push rules and opens the push settings', async () => {
  const notifications = enUS.connections.notifications;
  const title = enUS.channelNotifications.title;
  await setup({ 'settings:support.channelNotifications': ['read', 'update'] });
  const card = await cardOf(title);
  expect(
    await within(card).findByText(
      notifications.rules_other.replace('{{count}}', '2'),
    ),
  ).toBeInTheDocument();
  await userEvent.click(
    within(card).getByRole('button', { name: `${copy.manage} ${title}` }),
  );
  expect(screen.getByTestId('location')).toHaveTextContent(
    '/settings/channel-notifications',
  );
  cleanup();

  // Every rule off: set up, and nothing posts.
  await setup({ 'settings:support.channelNotifications': ['read'] }, [
    pushRule('feishu', false),
  ]);
  const off = await cardOf(title);
  expect(await within(off).findByText(notifications.off)).toBeInTheDocument();
  // One who may only read looks.
  expect(
    within(off).getByRole('button', { name: `${copy.view} ${title}` }),
  ).toBeInTheDocument();
  cleanup();

  // No rule yet: offered to set up.
  await setup(
    { 'settings:support.channelNotifications': ['read', 'update'] },
    [],
  );
  const none = await cardOf(title);
  expect(await within(none).findByText(notifications.none)).toBeInTheDocument();
  expect(
    within(none).getByRole('button', { name: `${copy.setUp} ${title}` }),
  ).toBeInTheDocument();
});

it('counts the document sources in use and opens their page', async () => {
  const read = enUS.connections.agentRead;
  await setup({ 'page:knowledge': ['access'] });
  const card = await cardOf(enUS.knowledgeSources.title);
  expect(
    await within(card).findByText(
      read.documents.sources_one.replace('{{count}}', '1'),
    ),
  ).toBeInTheDocument();
  await userEvent.click(within(card).getByRole('button'));
  expect(screen.getByTestId('location')).toHaveTextContent(
    '/knowledge-sources',
  );
});

it('shows neither card to someone who may read neither, and asks nothing', async () => {
  const api = await setup({});
  // Give the permission check its turn before looking.
  await screen.findByTestId('location');
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  expect(
    api.mock.calls.some(([call]) =>
      ['knowledgeSources', 'channelNotificationRules'].includes(call.path),
    ),
  ).toBe(false);
});
