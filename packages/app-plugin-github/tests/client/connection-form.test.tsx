import connections, {
  connectionFormsToken,
  DefaultConnectionFormRegistry,
  type ConnectionView,
} from '@nocobase/app-plugin-connections/client';
import type { ClientApplication } from '@nocobase/app-client';
import { renderWithApp } from '@nocobase/app-testing/client';
import { ServiceContainer } from '@nocobase/service-provider';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import github, { GITHUB_NS, GithubConnectionForm } from '../../client/index.js';
import { GithubFormProvider } from '../../client/providers/index.js';

const connection = {
  id: 'c1',
  platform: 'github',
  name: 'GitHub',
  enabled: true,
  settings: {},
  identity: { login: 'noco-bot' },
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  capabilities: ['issues', 'pullRequests', 'code'],
  capabilityChecks: null,
  secretsSet: ['token'],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} satisfies ConnectionView;

describe('GitHub connection form', () => {
  it('registers itself on the Connections page', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    await new GithubFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('github')).toMatchObject({
      title: { key: 'connection.title', ns: GITHUB_NS },
      defaultSettings: {},
      // The webhook's secret sits with its address, in the form.
      webhookInForm: true,
      // Issues and pull requests are followed, repositories read.
      purposes: ['issues', 'pullRequests', 'code'],
      capabilityDescriptions: {
        issues: { key: 'capabilities.issues', ns: GITHUB_NS },
        pullRequests: { key: 'capabilities.pullRequests', ns: GITHUB_NS },
        code: { key: 'capabilities.code', ns: GITHUB_NS },
      },
    });
  });

  it('asks for the token permissions and webhook events of the capabilities switched on', async () => {
    const form = (capabilities: readonly string[]) => (
      <GithubConnectionForm
        mode='create'
        connection={null}
        settings={{}}
        onSettingsChange={vi.fn()}
        secrets={{}}
        onSecretsChange={vi.fn()}
        secretsSet={[]}
        capabilities={capabilities}
        errors={{}}
        disabled={false}
      />
    );
    const { rerender } = await renderWithApp(
      form(['issues', 'pullRequests', 'code']),
      { namespace: GITHUB_NS, plugins: [connections(), github()] },
    );
    expect(
      await screen.findByText(
        /with Issues read and write, Pull requests read-only, Contents read-only, Metadata read-only, and enter it below/u,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/tick Issues, Pull requests, Issue comments\./u),
    ).toBeInTheDocument();
    rerender(form(['pullRequests']));
    expect(
      await screen.findByText(
        /with Pull requests read-only, Metadata read-only, and enter it below/u,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/tick Pull requests, Issue comments\./u),
    ).toBeInTheDocument();
    // Code alone takes no webhook: no webhook step and no Webhook section; the token's step is the only one.
    rerender(form(['code']));
    expect(
      await screen.findByText(
        /with Contents read-only, Metadata read-only, and enter it below/u,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/individual events/u)).toBeNull();
    expect(screen.queryByLabelText('Webhook secret')).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('shows which secrets are set and names the webhook address', async () => {
    const onSecretsChange = vi.fn();
    await renderWithApp(
      <GithubConnectionForm
        mode='edit'
        connection={connection}
        settings={{}}
        onSettingsChange={vi.fn()}
        secrets={{}}
        onSecretsChange={onSecretsChange}
        secretsSet={['token']}
        capabilities={['issues', 'pullRequests', 'code']}
        errors={{}}
        disabled={false}
      />,
      { namespace: GITHUB_NS, plugins: [connections(), github()] },
    );
    expect(await screen.findByText('Token')).toBeInTheDocument();
    expect(
      screen.getByText(/\/api\/connections\/c1\/webhook/u),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Webhook secret'), {
      target: { value: 'shh' },
    });
    expect(onSecretsChange).toHaveBeenLastCalledWith({ webhookSecret: 'shh' });
    // Before a test has read them, the form says nothing about repositories.
    expect(screen.queryByText('Repositories')).toBeNull();
  });

  it('lists the repositories the last test found the token reaching, or says there are none', async () => {
    const form = (repositories: unknown) => (
      <GithubConnectionForm
        mode='edit'
        connection={{
          ...connection,
          identity: { ...connection.identity, repositories },
        }}
        settings={{}}
        onSettingsChange={vi.fn()}
        secrets={{}}
        onSecretsChange={vi.fn()}
        secretsSet={['token']}
        capabilities={['issues', 'pullRequests', 'code']}
        errors={{}}
        disabled={false}
      />
    );
    const { rerender } = await renderWithApp(
      form([
        { fullName: 'noco/app', private: true },
        { fullName: 'noco/docs', private: false },
      ]),
      { namespace: GITHUB_NS, plugins: [connections(), github()] },
    );
    // Folded under its title and how many there are, since a token may reach a hundred.
    const title = await screen.findByText('Repositories');
    const list = title.closest('details');
    expect(list).not.toHaveAttribute('open');
    expect(list?.querySelector('summary')).toHaveTextContent('Repositories2');
    fireEvent.click(title);
    expect(list).toHaveAttribute('open');
    // Grouped under their account, each by its own name with the full name on hover.
    expect(screen.getByRole('heading', { name: 'noco 2' })).toBeInTheDocument();
    expect(screen.getByText('app').closest('li')).toHaveAttribute(
      'title',
      'noco/app',
    );
    expect(screen.getByText('docs')).toBeInTheDocument();
    rerender(form([]));
    expect(
      await screen.findByText(/^The token reaches no repository/u),
    ).toBeInTheDocument();
    // That one line alone: no field carries an update hint.
    expect(
      screen.queryByText(/^The repositories the token reaches/u),
    ).toBeNull();
  });

  it('keeps the webhook secret in the Webhook section, which waits for a saved connection', async () => {
    await renderWithApp(
      <GithubConnectionForm
        mode='create'
        connection={null}
        settings={{}}
        onSettingsChange={vi.fn()}
        secrets={{}}
        onSecretsChange={vi.fn()}
        secretsSet={[]}
        capabilities={['issues', 'pullRequests', 'code']}
        errors={{}}
        disabled={false}
      />,
      { namespace: GITHUB_NS, plugins: [connections(), github()] },
    );
    const section = (await screen.findByText('Webhook')).closest('section')!;
    expect(section).toHaveTextContent(
      'The address shows once the connection is saved.',
    );
    // GitHub says what its webhook is for, in place of the general line.
    expect(section).toHaveTextContent(
      /^Webhook\s*With it, changes and comments on issues and pull requests arrive within seconds/u,
    );
    expect(section).toContainElement(screen.getByLabelText('Webhook secret'));
    // The token is required; the webhook, and so its secret, is not.
    expect(screen.getByLabelText('Token', { exact: false })).toBeRequired();
    expect(screen.getByLabelText('Webhook secret')).not.toBeRequired();
  });
});
