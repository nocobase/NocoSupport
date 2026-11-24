import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import GithubPage from '../../client/pages/support/github/index.js';
import { TaskExternalCard } from '../../client/pages/support/tasks/detail/external-card.js';
import type { TaskDetail } from '../../client/pages/support/tasks/types.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

afterEach(cleanup);

const manager: Grants = { 'settings:support.github': ['read', 'update'] };
const reader: Grants = { 'settings:support.github': ['read'] };
const unset = {
  configured: false,
  enabled: false,
  login: null,
  defaultRepo: null,
  lastWebhookAt: null,
  lastSyncAt: null,
  lastError: null,
  demo: false,
};
const connected = {
  ...unset,
  configured: true,
  enabled: true,
  login: 'noco-bot',
  defaultRepo: 'noco/app',
};

function settings(
  grants: Grants,
  app: unknown,
  put: (call: ApiCall) => unknown = () => ({ data: connected }),
) {
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'supportGithub')
      return { data: app };
    if (call.method === 'GET' && call.path === 'supportGithub/webhookSetup')
      return { data: { path: '/main/webhooks/github', secret: 'abc123' } };
    if (call.method === 'PUT' && call.path === 'supportGithub')
      return put(call);
    if (call.method === 'DELETE' && call.path === 'supportGithub')
      return { data: unset };
    if (call.method === 'POST' && call.path === 'supportGithub/repositories')
      return {
        data: [
          { fullName: 'noco/app', private: true },
          { fullName: 'noco/docs', private: false },
        ],
      };
    throw new Error(`Unexpected ${call.method} ${call.path}`);
  });
  renderSupport(
    <Routes>
      <Route path='/settings/integrations/github' element={<GithubPage />} />
    </Routes>,
    { route: '/settings/integrations/github', grants, api },
  );
  return api;
}

const copy = enUS.github;

it('asks for the token the first time and says when GitHub refuses it', async () => {
  const api = settings(manager, unset, () =>
    apiError(400, 'GITHUB_CREDENTIALS_REFUSED'),
  );
  await userEvent.click(await screen.findByRole('button', { name: copy.save }));
  expect(await screen.findByText(copy.tokenRequired)).toBeInTheDocument();
  expect(api).not.toHaveBeenCalledWith(
    expect.objectContaining({ method: 'PUT' }),
  );

  await userEvent.type(screen.getByLabelText(new RegExp(copy.token)), 'nope');
  await userEvent.type(screen.getByLabelText(copy.defaultRepo), 'noco/app');
  await userEvent.keyboard('{Escape}');
  await userEvent.click(screen.getByRole('button', { name: copy.save }));
  expect(await screen.findByText(copy.refused)).toBeInTheDocument();
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({
      method: 'PUT',
      json: { token: 'nope', defaultRepo: 'noco/app', agentRepos: [] },
    }),
  );
  // The webhook has nothing to say before there is a connection.
  expect(screen.queryByText(copy.webhook)).not.toBeInTheDocument();
});

it('says under the default repository when GitHub has no such repository', async () => {
  settings(manager, connected, () => apiError(400, 'GITHUB_REPO_NOT_FOUND'));
  const repo = await screen.findByLabelText(copy.defaultRepo);
  await userEvent.clear(repo);
  await userEvent.type(repo, 'noco/NocuSupport');
  await userEvent.click(screen.getByRole('button', { name: copy.save }));
  expect(await screen.findByText(copy.repoNotFound)).toBeInTheDocument();
  expect(repo).toHaveAttribute('aria-invalid', 'true');
  // Typing again clears it.
  await userEvent.type(repo, 'x');
  expect(screen.queryByText(copy.repoNotFound)).toBeNull();
});

it('says when GitHub keeps the token out of a repository, in its own words, apart from one it has not got', async () => {
  const detail =
    'The noco organization forbids access via a fine-grained personal access token.';
  settings(manager, connected, () =>
    apiError(400, 'GITHUB_AGENT_REPO_FORBIDDEN', {
      metadata: { repo: 'noco/web', detail },
    }),
  );
  await userEvent.type(
    await screen.findByLabelText(copy.agentRepos),
    'noco/web',
  );
  await userEvent.keyboard('{Escape}');
  await userEvent.click(screen.getByRole('button', { name: copy.save }));
  expect(
    await screen.findByText(
      `${copy.agentRepoForbidden.replace('{{name}}', 'noco/web')} ${copy.githubSaid.replace('{{detail}}', detail)}`,
    ),
  ).toBeInTheDocument();
});

it('says GitHub asks to wait, apart from anything chosen', async () => {
  settings(manager, connected, () => apiError(429, 'GITHUB_RATE_LIMITED'));
  await userEvent.click(await screen.findByRole('button', { name: copy.save }));
  expect(await screen.findByText(copy.rateLimited)).toBeInTheDocument();
});

it('picks the default repository from those the token reaches, or takes one typed, saying when it is not among them', async () => {
  settings(manager, connected);
  const repo = await screen.findByLabelText(copy.defaultRepo);
  await screen.findAllByRole('button', { name: copy.pickRepo });
  // Clicking the field opens the list; typing narrows it.
  await userEvent.clear(repo);
  await userEvent.click(repo);
  expect(await screen.findAllByRole('option')).toHaveLength(2);
  await userEvent.type(repo, 'doc');
  expect(screen.getAllByRole('option')).toHaveLength(1);
  await userEvent.click(screen.getByRole('option', { name: 'noco/docs' }));
  expect(repo).toHaveValue('noco/docs');
  expect(screen.queryByText(copy.repoUnlisted)).toBeNull();
  await userEvent.clear(repo);
  await userEvent.type(repo, 'nocobase/nocobase');
  expect(screen.getByText(copy.repoUnlisted)).toBeInTheDocument();
});

it('lists the repositories the agents may read apart from the default one, says which the token cannot read, and saves them', async () => {
  const api = settings(
    manager,
    {
      ...connected,
      agentRepos: [
        { fullName: 'noco/app', contents: true },
        { fullName: 'noco/docs', contents: false },
      ],
    },
    (call) => {
      const names = (call.json as { agentRepos: string[] }).agentRepos;
      if (names.includes('noco/gone'))
        return apiError(400, 'GITHUB_AGENT_REPO_NOT_FOUND', {
          metadata: { repo: 'noco/gone' },
        });
      return {
        data: {
          ...connected,
          agentRepos: names.map((fullName) => ({ fullName, contents: true })),
        },
      };
    },
  );
  expect(await screen.findByText(copy.agentRepos)).toBeInTheDocument();
  // The repository whose contents the token cannot read says what that costs.
  expect(screen.getAllByText(copy.agentRepoNoContents)).toHaveLength(1);
  expect(screen.getByText(copy.agentRepoNoContentsHint)).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole('button', {
      name: copy.agentRepoRemove.replace('{{name}}', 'noco/docs'),
    }),
  );
  expect(screen.queryByText(copy.agentRepoNoContents)).toBeNull();
  const add = screen.getByLabelText(copy.agentRepos);
  await userEvent.type(add, 'noco/gone');
  await userEvent.keyboard('{Escape}');
  await userEvent.click(
    screen.getByRole('button', { name: copy.agentRepoAdd }),
  );
  await userEvent.click(screen.getByRole('button', { name: copy.save }));
  expect(
    await screen.findByText(
      copy.agentRepoNotFound.replace('{{name}}', 'noco/gone'),
    ),
  ).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole('button', {
      name: copy.agentRepoRemove.replace('{{name}}', 'noco/gone'),
    }),
  );
  await userEvent.click(screen.getByRole('button', { name: copy.save }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'PUT',
        json: { defaultRepo: 'noco/app', agentRepos: ['noco/app'] },
      }),
    ),
  );
  // A repository typed and not added is saved with the others.
  await userEvent.type(screen.getByLabelText(copy.agentRepos), 'noco/web');
  await userEvent.keyboard('{Escape}');
  await userEvent.click(screen.getByRole('button', { name: copy.save }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'PUT',
        json: { defaultRepo: 'noco/app', agentRepos: ['noco/app', 'noco/web'] },
      }),
    ),
  );
});

it('shows the webhook to who may change it, and keeps a saved token out of the form', async () => {
  settings(manager, connected);
  expect(await screen.findByText(copy.webhook)).toBeInTheDocument();
  expect(screen.getByLabelText(new RegExp(copy.token))).toHaveValue('');
  expect(screen.getByLabelText(copy.defaultRepo)).toHaveValue('noco/app');
  expect(screen.getByText(copy.state.connected)).toBeInTheDocument();
});

it('disconnects only once confirmed', async () => {
  const api = settings(manager, connected);
  await userEvent.click(
    await screen.findByRole('button', { name: copy.disconnect }),
  );
  const dialog = await screen.findByRole('alertdialog');
  expect(dialog).toHaveTextContent(copy.disconnectTitle);
  expect(api).not.toHaveBeenCalledWith(
    expect.objectContaining({ method: 'DELETE' }),
  );
  await userEvent.click(screen.getByRole('button', { name: copy.disconnect }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'DELETE', path: 'supportGithub' }),
    ),
  );
  expect(await screen.findByText(copy.disconnected)).toBeInTheDocument();
});

it('offers the repositories of a token as soon as it is typed, before it is saved', async () => {
  const api = settings(manager, unset);
  const repo = await screen.findByLabelText(copy.defaultRepo);
  // Nothing to offer before there is a token.
  expect(
    screen.queryByRole('button', { name: copy.pickRepo }),
  ).not.toBeInTheDocument();
  await userEvent.type(
    screen.getByLabelText(new RegExp(copy.token)),
    'github_pat_new',
  );
  await userEvent.click(
    (await screen.findAllByRole('button', { name: copy.pickRepo }))[0]!,
  );
  expect(await screen.findAllByRole('option')).toHaveLength(2);
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({
      method: 'POST',
      path: 'supportGithub/repositories',
      json: { token: 'github_pat_new' },
    }),
  );
  expect(repo).toHaveValue('');
});

it('lists the repositories of another token whole though the field still holds the repository of the connection before', async () => {
  // The demo's connection, its made-up repository as the default: none of the new token's repositories matches it.
  settings(manager, {
    ...connected,
    demo: true,
    login: 'nocobase-demo',
    defaultRepo: 'nocobase-demo/nocobase',
  });
  const repo = await screen.findByLabelText(copy.defaultRepo);
  expect(repo).toHaveValue('nocobase-demo/nocobase');
  await userEvent.type(
    screen.getByLabelText(new RegExp(copy.token)),
    'github_pat_new',
  );
  await screen.findByText(copy.repoUnlisted);
  // Clicked, the list opens with every repository, not narrowed by the name it holds to nothing.
  await userEvent.click(repo);
  expect(await screen.findAllByRole('option')).toHaveLength(2);
  // Typing narrows it from there.
  await userEvent.clear(repo);
  await userEvent.type(repo, 'docs');
  await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
  await userEvent.click(screen.getByRole('option', { name: /noco\/docs/u }));
  expect(repo).toHaveValue('noco/docs');
});

it('offers no disconnecting before there is a connection', async () => {
  settings(manager, unset);
  expect(
    await screen.findByRole('button', { name: copy.save }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: copy.disconnect }),
  ).not.toBeInTheDocument();
});

it("says the demo's connection is the demo's, and how to make it real", async () => {
  settings(manager, {
    ...connected,
    demo: true,
    login: 'nocobase-demo',
    defaultRepo: 'nocobase-demo/nocobase',
  });
  expect(await screen.findByText(copy.demo)).toBeInTheDocument();
  expect(screen.getByText(copy.demoHint)).toBeInTheDocument();
  // How to make it real: the steps for a token of one's own, folded until opened, the page to make it on linked right
  // after its name.
  const tokenText = enUS.setupGuide.github.token.replace(
    '{link}',
    ' github.com/settings/personal-access-tokens/new',
  );
  // The step's words, split by the link they hold, read as one paragraph.
  const tokenStep = (_: string, element: Element | null) =>
    element?.tagName === 'P' && element.textContent === tokenText;
  expect(screen.queryByText(tokenStep)).not.toBeInTheDocument();
  await userEvent.click(
    // Its own card on the page, named by its title and the hint beside it.
    screen.getByRole('button', {
      name: new RegExp(`^${enUS.setupGuide.title}`),
    }),
  );
  expect(screen.getByText(tokenStep)).toBeVisible();
  expect(
    screen.getByRole('link', {
      name: 'github.com/settings/personal-access-tokens/new',
    }),
  ).toHaveAttribute(
    'href',
    'https://github.com/settings/personal-access-tokens/new',
  );
});

it('leaves a reader with the state and no form to send, nor the secret', async () => {
  settings(reader, { ...connected, lastError: 'GITHUB_UNAUTHORIZED' });
  expect(await screen.findByText(copy.state.error)).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: copy.save }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText(copy.webhook)).not.toBeInTheDocument();
});

const ours = {
  id: 'k-1',
  can: { handle: true, delete: true },
  external: null,
} as unknown as TaskDetail;
const theirs = {
  ...ours,
  external: {
    platform: 'github',
    key: 'noco/app#12',
    url: 'https://github.com/noco/app/issues/12',
    syncStatus: 'synced',
    syncError: null,
    syncedAt: '2026-11-06T00:00:00.000Z',
  },
} as unknown as TaskDetail;

async function card(task: TaskDetail, answer: (call: ApiCall) => unknown) {
  const onChanged = vi.fn();
  const api = vi.fn(answer);
  await renderSupport(<TaskExternalCard task={task} onChanged={onChanged} />, {
    route: '/',
    grants: {},
    api,
  });
  return { api, onChanged };
}

const tasks = enUS.tasks.external;

it('shows nothing on a task of ours: it follows an issue only from its creation', async () => {
  await card(ours, () => ({}));
  expect(
    screen.queryByRole('region', { name: tasks.title }),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('links out to the issue, says when it is lost, and stops following it once confirmed', async () => {
  const { api, onChanged } = await card(
    {
      ...theirs,
      external: {
        ...theirs.external,
        syncStatus: 'failed',
        syncError: 'GITHUB_NOT_FOUND',
      },
    } as TaskDetail,
    () => ({ data: ours }),
  );
  expect(screen.getByRole('link', { name: 'noco/app#12' })).toHaveAttribute(
    'href',
    'https://github.com/noco/app/issues/12',
  );
  expect(screen.getByText(tasks.failed)).toBeInTheDocument();
  // Stopping to follow it asks first.
  await userEvent.click(screen.getByRole('button', { name: tasks.unlink }));
  const confirm = await screen.findByRole('alertdialog');
  expect(
    within(confirm).getByText(
      tasks.unlinkConfirm.title.replace('{{key}}', 'noco/app#12'),
    ),
  ).toBeInTheDocument();
  expect(api).not.toHaveBeenCalledWith(
    expect.objectContaining({ method: 'DELETE' }),
  );
  await userEvent.click(
    within(confirm).getByRole('button', { name: tasks.unlink }),
  );
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({
      path: 'tasks/k-1/externalLink',
      method: 'DELETE',
    }),
  );
});
