import connections, {
  connectionFormsToken,
  DefaultConnectionFormRegistry,
  type ConnectionView,
} from '@nocobase/app-plugin-connections/client';
import { renderWithApp } from '@nocobase/app-testing/client';
import { ServiceContainer } from '@nocobase/service-provider';
import type { ClientApplication } from '@nocobase/app-client';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import teams, { TEAMS_NS, TeamsConnectionForm } from '../../client/index.js';
import { TeamsFormProvider } from '../../client/providers/index.js';

const APP_ID = '11111111-1111-1111-1111-111111111111';
const TENANT = '22222222-2222-2222-2222-222222222222';
const connection = {
  id: 'c1',
  platform: 'teams',
  name: 'Microsoft Teams',
  enabled: true,
  settings: { appId: APP_ID, tenantId: TENANT, multiTenant: false },
  identity: { appId: APP_ID, tenantId: TENANT },
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  capabilities: [],
  capabilityChecks: null,
  secretsSet: ['appSecret'],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} satisfies ConnectionView;

describe('Teams connection form', () => {
  it('registers itself on the Connections page', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    await new TeamsFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('teams')).toMatchObject({
      title: { key: 'connection.title', ns: TEAMS_NS },
      defaultSettings: { appId: '', tenantId: '', multiTenant: false },
    });
  });

  it('shows the secret as set, never its value, checks the IDs and names the messaging endpoint', async () => {
    const onSettingsChange = vi.fn();
    const onSecretsChange = vi.fn();
    await renderWithApp(
      <TeamsConnectionForm
        mode='edit'
        connection={connection}
        settings={connection.settings}
        onSettingsChange={onSettingsChange}
        secrets={{}}
        onSecretsChange={onSecretsChange}
        secretsSet={['appSecret']}
        errors={{}}
        disabled={false}
      />,
      { namespace: TEAMS_NS, plugins: [connections(), teams()] },
    );
    expect(await screen.findByText('Client secret')).toBeInTheDocument();
    expect(
      screen.getByText(/\/api\/connections\/c1\/webhook/u),
    ).toBeInTheDocument();
    const appId = screen.getByLabelText('Microsoft App ID', { exact: false });
    expect(appId).toHaveValue(APP_ID);
    fireEvent.change(appId, { target: { value: 'contoso' } });
    expect(onSettingsChange).toHaveBeenLastCalledWith({
      ...connection.settings,
      appId: 'contoso',
    });
    fireEvent.click(
      screen.getByLabelText('This bot was created as multi-tenant', {
        exact: false,
      }),
    );
    expect(onSettingsChange).toHaveBeenLastCalledWith({
      ...connection.settings,
      multiTenant: true,
    });
    fireEvent.change(screen.getByLabelText('Client secret', { exact: false }), {
      target: { value: 'new-secret' },
    });
    expect(onSecretsChange).toHaveBeenLastCalledWith({
      appSecret: 'new-secret',
    });
  });
});
