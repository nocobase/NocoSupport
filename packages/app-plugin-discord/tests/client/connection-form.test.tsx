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

import discord, {
  DISCORD_NS,
  DiscordConnectionForm,
} from '../../client/index.js';
import { DiscordFormProvider } from '../../client/providers/index.js';

const connection = {
  id: 'c1',
  platform: 'discord',
  name: 'Support',
  enabled: true,
  settings: { staffRoleIds: ['100000000000000005'] },
  identity: { applicationId: '100000000000000002' },
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  secretsSet: ['botToken'],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} satisfies ConnectionView;

describe('Discord connection form', () => {
  it('registers itself on the Connections page', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    await new DiscordFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('discord')).toMatchObject({
      title: { key: 'connection.title', ns: DISCORD_NS },
      defaultSettings: { staffRoleIds: [] },
    });
  });

  it('shows the token as set, never its value, edits the staff roles and offers the invite link', async () => {
    const onSettingsChange = vi.fn();
    const onSecretsChange = vi.fn();
    await renderWithApp(
      <DiscordConnectionForm
        mode='edit'
        connection={connection}
        settings={connection.settings}
        onSettingsChange={onSettingsChange}
        secrets={{}}
        onSecretsChange={onSecretsChange}
        secretsSet={['botToken']}
        errors={{}}
        disabled={false}
      />,
      { namespace: DISCORD_NS, plugins: [connections(), discord()] },
    );
    expect(await screen.findByText('Bot token')).toBeInTheDocument();
    expect(screen.getByText('Discord developer portal')).toHaveAttribute(
      'href',
      'https://discord.com/developers/applications',
    );
    const roles = screen.getByLabelText('Roles your colleagues hold');
    expect(roles).toHaveValue('100000000000000005');
    fireEvent.change(roles, { target: { value: '100000000000000005, staff' } });
    expect(onSettingsChange).toHaveBeenLastCalledWith({
      staffRoleIds: ['100000000000000005', 'staff'],
    });
    expect(
      screen.getByText('A role ID is 17 to 20 digits'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /discord\.com\/oauth2\/authorize\?client_id=100000000000000002/u,
      ),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Bot token'), {
      target: { value: 'new-token' },
    });
    expect(onSecretsChange).toHaveBeenLastCalledWith({ botToken: 'new-token' });
  });
});
