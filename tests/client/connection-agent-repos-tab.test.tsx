import type { ApiCall } from '@nocobase/app-testing/client';
import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { ConnectionAgentReposTab } from '../../client/components/connection-agent-repos-tab.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.github;
const manager: Grants = { 'settings:support.github': ['read', 'update'] };
const reader: Grants = { 'settings:support.github': ['read'] };

const connection = (id: string, platform = 'github'): ConnectionView => ({
  id,
  platform,
  name: 'GitHub',
  enabled: true,
  settings: {},
  identity: null,
  capabilities: ['issues', 'code'],
  capabilityChecks: null,
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  secretsSet: ['token'],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

function setup(
  grants: Grants,
  id = 'support-github',
  put: (call: ApiCall) => unknown = (call) => ({
    data: (call.json as { agentRepos: string[] }).agentRepos.map(
      (fullName) => ({ fullName, contents: true }),
    ),
  }),
  platform = 'github',
) {
  // What the server keeps, so the page reads back what it saved.
  let agentRepos: unknown = [{ fullName: 'noco/app', contents: true }];
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'supportGithub')
      return {
        data: { configured: true, connectionId: 'support-github', agentRepos },
      };
    if (call.method === 'POST' && call.path === 'supportGithub/repositories')
      return { data: [{ fullName: 'noco/docs', private: false }] };
    if (call.method === 'PUT' && call.path === 'supportGithub/agentRepos') {
      const answer = put(call);
      if (!(answer instanceof Response))
        agentRepos = (answer as { data: unknown }).data;
      return answer;
    }
    throw new Error(`Unexpected ${call.method} ${call.path}`);
  });
  renderSupport(
    <ConnectionAgentReposTab connection={connection(id, platform)} editable />,
    { route: `/settings/connections/${id}`, grants, api },
  );
  return api;
}

it('saves only the agents’ repositories from Support’s GitHub connection', async () => {
  const api = setup(manager);
  expect(await screen.findByText('noco/app')).toBeInTheDocument();
  // A repository typed and not added is saved with the others.
  await userEvent.type(screen.getByLabelText(copy.agentRepos), 'noco/web');
  await userEvent.keyboard('{Escape}');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'PUT',
        path: 'supportGithub/agentRepos',
        json: { agentRepos: ['noco/app', 'noco/web'] },
      }),
    ),
  );
  expect(await screen.findByText('noco/web')).toBeInTheDocument();
});

it('says which repository GitHub does not have', async () => {
  setup(manager, 'support-github', () =>
    apiError(400, 'GITHUB_AGENT_REPO_NOT_FOUND', {
      metadata: { repo: 'noco/gone' },
    }),
  );
  await screen.findByText('noco/app');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(
    await screen.findByText(
      copy.agentRepoNotFound.replace('{{name}}', 'noco/gone'),
    ),
  ).toBeInTheDocument();
});

it('lets one who may only read see the list without saving it', async () => {
  const api = setup(reader);
  expect(await screen.findByText('noco/app')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  expect(api).not.toHaveBeenCalledWith(
    expect.objectContaining({ method: 'PUT' }),
  );
});

it('shows nothing on another GitHub connection, another platform, or to one who may not read the settings', async () => {
  setup(manager, 'other-github');
  await waitFor(() =>
    expect(screen.queryByLabelText(copy.agentRepos)).toBeNull(),
  );
  expect(screen.queryByText('noco/app')).toBeNull();
  cleanup();
  const slack = setup(manager, 'support-github', undefined, 'slack');
  expect(screen.queryByLabelText(copy.agentRepos)).toBeNull();
  expect(slack).not.toHaveBeenCalled();
  cleanup();
  const none = setup({});
  expect(screen.queryByLabelText(copy.agentRepos)).toBeNull();
  expect(none).not.toHaveBeenCalled();
});
