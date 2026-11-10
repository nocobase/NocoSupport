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
      json: { token: 'nope', defaultRepo: 'noco/app' },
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

it('picks the default repository from those the token reaches, or takes one typed, saying when it is not among them', async () => {
  settings(manager, connected);
  const repo = await screen.findByLabelText(copy.defaultRepo);
  await screen.findByRole('button', { name: copy.pickRepo });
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
    await screen.findByRole('button', { name: copy.pickRepo }),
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
  expect(screen.queryByText(copy.connectionHint)).not.toBeInTheDocument();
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
  linkable: { platform: 'github', defaultRepo: 'noco/app' },
} as unknown as TaskDetail;
const theirs = {
  ...ours,
  linkable: null,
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

it('shows nothing on a task of ours without a connection', async () => {
  await card({ ...ours, linkable: null } as TaskDetail, () => ({}));
  expect(
    screen.queryByRole('region', { name: tasks.title }),
  ).not.toBeInTheDocument();
});

it('links an issue, and says why when GitHub has no such issue', async () => {
  let fail = true;
  const { api, onChanged } = await card(ours, () =>
    fail ? apiError(400, 'GITHUB_NOT_FOUND') : { data: theirs },
  );
  await userEvent.click(screen.getByRole('button', { name: tasks.link }));
  const input = screen.getByRole('textbox', { name: tasks.linkLabel });
  await userEvent.type(input, 'noco/app#12{Enter}');
  expect(
    await screen.findByText(tasks.errors.GITHUB_NOT_FOUND),
  ).toBeInTheDocument();
  expect(onChanged).not.toHaveBeenCalled();
  fail = false;
  await userEvent.click(screen.getByRole('button', { name: tasks.linkSubmit }));
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  expect(api).toHaveBeenLastCalledWith(
    expect.objectContaining({
      path: 'tasks/k-1/externalLink',
      method: 'POST',
      json: { url: 'noco/app#12', platform: 'github' },
    }),
  );
});

it('starts a new issue in the default repository', async () => {
  const { api, onChanged } = await card(ours, () => ({ data: theirs }));
  await userEvent.click(screen.getByRole('button', { name: tasks.create }));
  expect(screen.getByRole('textbox', { name: tasks.createLabel })).toHaveValue(
    'noco/app',
  );
  await userEvent.click(
    screen.getByRole('button', { name: tasks.createSubmit }),
  );
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({
      path: 'tasks/k-1/externalIssue',
      json: { repo: 'noco/app', platform: 'github' },
    }),
  );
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
  // Stopping is offered beside the failure, and asks first.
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
