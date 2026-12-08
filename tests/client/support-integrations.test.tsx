import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import ConnectionsPage from '../../client/pages/support/connections/index.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.integrations;
const github = enUS.navigation.github;
const reader: Grants = { 'settings:support.github': ['read'] };
const manager: Grants = { 'settings:support.github': ['read', 'update'] };
const connected = {
  configured: true,
  enabled: true,
  login: 'noco-bot',
  lastError: null,
};

/** The push rules the notifications group counts: two enabled on Discord (a bot and a webhook), one off on Feishu. */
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
const pushRules = [
  pushRule('discord', true),
  pushRule('discord-webhook', true),
  pushRule('feishu', false),
];

async function setup(grants: Grants, app: () => unknown = () => connected) {
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'supportGithub')
      return app() instanceof Response ? app() : { data: app() };
    if (call.method === 'GET' && call.path === 'supportStudio')
      return { data: { ...connected, login: 'pm@nocobase.example' } };
    if (call.method === 'GET' && call.path === 'knowledgeSources')
      return { data: [{ enabled: true }, { enabled: false }] };
    if (call.method === 'GET' && call.path === 'channelNotificationRules')
      return { data: pushRules };
    return new Response(null, { status: 404 });
  });
  await renderSupport(
    <Routes>
      <Route path='/settings/connections' element={<ConnectionsPage />} />
      <Route path='*' element={null} />
    </Routes>,
    { route: '/settings/connections', grants, api },
  );
  return api;
}

const groups = enUS.connections.groups;
/** One purpose's group on the Connections page. */
const group = (title: string) => screen.findByRole('region', { name: title });
// GitHub has a card in the agents' group too: this is the one for tasks.
const card = async () =>
  (await within(await group(groups.tasks.title)).findByText(github)).closest(
    'li',
  ) as HTMLElement;

it('shows GitHub connected, under its account, and opens its page', async () => {
  await setup(reader);
  const item = await card();
  expect(
    await within(item).findByText(copy.status.connected),
  ).toBeInTheDocument();
  expect(
    within(item).getByText(copy.github.summary.replace('{{name}}', 'noco-bot')),
  ).toBeInTheDocument();
  await userEvent.click(
    within(item).getByRole('button', { name: `${copy.view} ${github}` }),
  );
  expect(screen.getByTestId('location')).toHaveTextContent(
    '/settings/integrations/github',
  );
});

it('offers to set GitHub up to who may, when it has no token', async () => {
  await setup(manager, () => ({
    configured: false,
    enabled: false,
    login: null,
    lastError: null,
  }));
  const item = await card();
  expect(
    await within(item).findByText(copy.status.notConfigured),
  ).toBeInTheDocument();
  expect(
    within(item).getByRole('button', { name: `${copy.setUp} ${github}` }),
  ).toBeInTheDocument();
});

it('says when the reads are failing, and when following is off', async () => {
  await setup(manager, () => ({ ...connected, lastError: 'GITHUB_FORBIDDEN' }));
  expect(
    await within(await card()).findByText(copy.status.error),
  ).toBeInTheDocument();
  cleanup();
  await setup(manager, () => ({ ...connected, enabled: false }));
  expect(
    await within(await card()).findByText(copy.status.off),
  ).toBeInTheDocument();
});

it('shows NocoStudio as the other integrations, under its own grant, and opens its page', async () => {
  await setup({ ...reader, 'settings:support.studio': ['read'] });
  const item = (await screen.findByText(copy.studio.name)).closest(
    'li',
  ) as HTMLElement;
  expect(
    await within(item).findByText(
      copy.studio.summary.replace('{{name}}', 'pm@nocobase.example'),
    ),
  ).toBeInTheDocument();
  await userEvent.click(
    within(item).getByRole('button', {
      name: `${copy.view} ${copy.studio.name}`,
    }),
  );
  expect(screen.getByTestId('location')).toHaveTextContent(
    '/settings/integrations/studio',
  );
  // Nothing is planned and not built any more: no card says coming soon.
  cleanup();
  await setup(reader);
  await card();
  expect(screen.queryByText(copy.studio.name)).toBeNull();
});

it('shows what the agents read in a group of its own: GitHub again, by its repositories, and the document sources', async () => {
  const read = enUS.connections.agentRead;
  await setup({ ...manager, 'page:knowledge': ['access'] }, () => ({
    ...connected,
    agentRepos: [{ fullName: 'noco/app', contents: true }],
  }));
  const agents = await group(groups.agentRead.title);
  // The same connection, shown for its other purpose: how many repositories, and a way to its part of the page.
  const repos = (await within(agents).findByText(github)).closest(
    'li',
  ) as HTMLElement;
  expect(
    await within(repos).findByText(
      read.github.repos_one.replace('{{count}}', '1'),
    ),
  ).toBeInTheDocument();
  await userEvent.click(
    within(repos).getByRole('button', {
      name: `${copy.manage} ${github}: ${groups.agentRead.title}`,
    }),
  );
  expect(screen.getByTestId('location')).toHaveTextContent(
    '/settings/integrations/github',
  );
  cleanup();

  // Nothing chosen yet: it says so, and offers to set it up. Only the sources in use are counted.
  await setup({ ...manager, 'page:knowledge': ['access'] });
  const again = await group(groups.agentRead.title);
  expect(await within(again).findByText(read.github.none)).toBeInTheDocument();
  const documents = (
    await within(again).findByText(enUS.knowledgeSources.title)
  ).closest('li') as HTMLElement;
  expect(
    await within(documents).findByText(
      read.documents.sources_one.replace('{{count}}', '1'),
    ),
  ).toBeInTheDocument();
  cleanup();

  // Someone with the knowledge base alone sees that group and no other.
  await setup({ 'page:knowledge': ['access'] });
  await group(groups.agentRead.title);
  expect(screen.queryByRole('region', { name: groups.tasks.title })).toBeNull();
  expect(
    screen.queryByRole('region', { name: groups.channels.title }),
  ).toBeNull();
});

it('shows where ticket events are posted in a group of its own, a card per platform counting its enabled push rules', async () => {
  const notifications = enUS.connections.notifications;
  await setup({ 'settings:support.channelNotifications': ['read', 'update'] });
  const posts = await group(groups.notifications.title);
  const discord = (await within(posts).findByText('Discord')).closest(
    'li',
  ) as HTMLElement;
  expect(
    await within(discord).findByText(
      notifications.rules_other.replace('{{count}}', '2'),
    ),
  ).toBeInTheDocument();
  // Feishu's only rule is off: it is set up, and says nothing posts.
  const feishu = (
    await within(posts).findByText(enUS.tickets.source.feishu)
  ).closest('li') as HTMLElement;
  expect(within(feishu).getByText(notifications.off)).toBeInTheDocument();
  // Slack has no rule yet.
  const slack = (
    await within(posts).findByText(enUS.tickets.source.slack)
  ).closest('li') as HTMLElement;
  expect(within(slack).getByText(notifications.none)).toBeInTheDocument();
  await userEvent.click(
    within(feishu).getByRole('button', {
      name: `${copy.manage} ${enUS.tickets.source.feishu}: ${groups.notifications.title}`,
    }),
  );
  expect(screen.getByTestId('location')).toHaveTextContent(
    '/settings/channel-notifications',
  );
  cleanup();

  // One who may only read the push settings looks; nothing else on the page shows to them.
  await setup({ 'settings:support.channelNotifications': ['read'] });
  const readOnly = await group(groups.notifications.title);
  expect(
    await within(readOnly).findAllByRole('button', {
      name: new RegExp(`^${copy.view} `, 'u'),
    }),
  ).toHaveLength(3);
  expect(screen.queryByRole('region', { name: groups.tasks.title })).toBeNull();
});

it('refuses someone who may read no integration, and asks nothing', async () => {
  const api = await setup({});
  expect(
    await screen.findByRole('heading', { name: 'Access denied' }),
  ).toBeInTheDocument();
  expect(api.mock.calls.some(([call]) => call.path === 'supportGithub')).toBe(
    false,
  );
});
