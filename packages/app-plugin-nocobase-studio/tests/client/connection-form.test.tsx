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

import studio, { STUDIO_NS, StudioConnectionForm } from '../../client/index.js';
import { StudioFormProvider } from '../../client/providers/index.js';

const settings = {
  server: 'https://studio.example.com/main',
  defaultOwner: null,
};
const connection = {
  id: 'c1',
  platform: 'studio',
  name: 'NocoBase Studio',
  enabled: true,
  settings,
  identity: { login: 'pm@nocobase.example' },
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

describe('NocoBase Studio connection form', () => {
  it('registers itself on the Connections page', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    await new StudioFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('studio')).toMatchObject({
      title: { key: 'connection.title', ns: STUDIO_NS },
      defaultSettings: { server: '', defaultOwner: null },
    });
  });

  it('edits the server, the default owner and the API key', async () => {
    const onSettingsChange = vi.fn();
    const onSecretsChange = vi.fn();
    await renderWithApp(
      <StudioConnectionForm
        mode='edit'
        connection={connection}
        settings={settings}
        onSettingsChange={onSettingsChange}
        secrets={{}}
        onSecretsChange={onSecretsChange}
        secretsSet={['token']}
        errors={{}}
        disabled={false}
      />,
      { namespace: STUDIO_NS, plugins: [connections(), studio()] },
    );
    const server = await screen.findByLabelText('Server address', {
      exact: false,
    });
    expect(server).toHaveValue(settings.server);
    fireEvent.change(server, { target: { value: 'studio.test/main' } });
    expect(onSettingsChange).toHaveBeenLastCalledWith({
      ...settings,
      server: 'studio.test/main',
    });
    fireEvent.change(screen.getByLabelText('Default owner', { exact: false }), {
      target: { value: 'u-ann' },
    });
    expect(onSettingsChange).toHaveBeenLastCalledWith({
      ...settings,
      defaultOwner: 'u-ann',
    });
    fireEvent.change(screen.getByLabelText('API key', { exact: false }), {
      target: { value: 'k' },
    });
    expect(onSecretsChange).toHaveBeenLastCalledWith({ token: 'k' });
  });
});
