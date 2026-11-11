import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import IntegrationsPage from '../../client/pages/support/integrations/index.js';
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

async function setup(grants: Grants, app: () => unknown = () => connected) {
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'supportGithub')
      return app() instanceof Response ? app() : { data: app() };
    if (call.method === 'GET' && call.path === 'supportStudio')
      return { data: { ...connected, login: 'pm@nocobase.example' } };
    return new Response(null, { status: 404 });
  });
  await renderSupport(
    <Routes>
      <Route path='/settings/integrations' element={<IntegrationsPage />} />
      <Route path='*' element={null} />
    </Routes>,
    { route: '/settings/integrations', grants, api },
  );
  return api;
}

const card = async () =>
  (await screen.findByText(github)).closest('li') as HTMLElement;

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

it('refuses someone who may read no integration, and asks nothing', async () => {
  const api = await setup({});
  expect(
    await screen.findByRole('heading', { name: 'Access denied' }),
  ).toBeInTheDocument();
  expect(api.mock.calls.some(([call]) => call.path === 'supportGithub')).toBe(
    false,
  );
});
