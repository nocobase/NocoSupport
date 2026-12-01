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
    });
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
  });
});
