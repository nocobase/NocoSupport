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

import linear, { LINEAR_NS, LinearConnectionForm } from '../../client/index.js';
import { LinearFormProvider } from '../../client/providers/index.js';

const connection = {
  id: 'c1',
  platform: 'linear',
  name: 'Linear',
  enabled: true,
  settings: {},
  identity: { login: 'bot@noco.test' },
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  capabilities: [],
  capabilityChecks: null,
  secretsSet: ['token'],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} satisfies ConnectionView;

describe('Linear connection form', () => {
  it('registers itself on the Connections page', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    await new LinearFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('linear')).toMatchObject({
      title: { key: 'connection.title', ns: LINEAR_NS },
      defaultSettings: {},
    });
  });

  it('shows which secrets are set and names the webhook address', async () => {
    const onSecretsChange = vi.fn();
    await renderWithApp(
      <LinearConnectionForm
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
      { namespace: LINEAR_NS, plugins: [connections(), linear()] },
    );
    expect(await screen.findByText('API key')).toBeInTheDocument();
    expect(
      screen.getByText(/\/api\/connections\/c1\/webhook/u),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Webhook signing secret'), {
      target: { value: 'shh' },
    });
    expect(onSecretsChange).toHaveBeenLastCalledWith({ webhookSecret: 'shh' });
  });
});
