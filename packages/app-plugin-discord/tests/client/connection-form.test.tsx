import connections, {
  connectionFormsToken,
  DefaultConnectionFormRegistry,
  type ConnectionView,
} from '@nocobase/app-plugin-connections/client';
import messaging, {
  DefaultMessagingPlatformRegistry,
  messagingPlatformsToken,
} from '@nocobase/app-plugin-messaging/client';
import { renderWithApp } from '@nocobase/app-testing/client';
import { ServiceContainer } from '@nocobase/service-provider';
import type { ClientApplication } from '@nocobase/app-client';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import discord, {
  DISCORD_NS,
  DiscordConnectionForm,
  DiscordWebhookConnectionForm,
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
  capabilities: [],
  capabilityChecks: null,
  secretsSet: ['botToken'],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} satisfies ConnectionView;

describe('Discord connection form', () => {
  it('registers itself on the Connections page and names its threads for messaging', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    const platforms = new DefaultMessagingPlatformRegistry();
    container.singleton(messagingPlatformsToken, () => platforms);
    await new DiscordFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('discord')).toMatchObject({
      title: { key: 'connection.title', ns: DISCORD_NS },
      defaultSettings: { staffRoleIds: [] },
      account: { key: 'connection.account', ns: DISCORD_NS },
      runs: false,
      purposes: ['messaging', 'notifications'],
      capabilityDescriptions: {
        notifications: { key: 'capabilities.notifications', ns: DISCORD_NS },
      },
    });
    // A channel webhook is its own platform, which can only post notifications.
    expect(registry.get('discord-webhook')).toMatchObject({
      title: { key: 'webhook.title', ns: DISCORD_NS },
      account: { key: 'webhook.account', ns: DISCORD_NS },
      purposes: ['notifications'],
      runs: false,
      defaultSettings: {},
    });
    // Messaging pages say Thread, as Discord does.
    expect(platforms.get('discord')).toEqual({
      platform: 'discord',
      thread: { key: 'messaging.thread', ns: DISCORD_NS },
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
        capabilities={['messaging']}
        errors={{}}
        disabled={false}
      />,
      {
        namespace: DISCORD_NS,
        plugins: [connections(), messaging(), discord()],
      },
    );
    expect(await screen.findByText('Bot token')).toBeInTheDocument();
    expect(screen.getByText('Discord developer portal')).toHaveAttribute(
      'href',
      'https://discord.com/developers/applications',
    );
    const roles = screen.getByLabelText('Internal member role IDs');
    expect(roles).toHaveValue('100000000000000005');
    fireEvent.change(roles, { target: { value: '100000000000000005, staff' } });
    expect(onSettingsChange).toHaveBeenLastCalledWith({
      staffRoleIds: ['100000000000000005', 'staff'],
    });
    expect(
      screen.getByText('A role ID is 17 to 20 digits'),
    ).toBeInTheDocument();
    // The invite link is a value to copy or open, shown whole.
    expect(
      screen.getByText(
        /discord\.com\/oauth2\/authorize\?client_id=100000000000000002/u,
      ),
    ).toBeInTheDocument();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    fireEvent.click(screen.getByRole('button', { name: 'Open Invite link' }));
    expect(open).toHaveBeenCalledWith(
      expect.stringMatching(/client_id=100000000000000002/u),
      '_blank',
      'noopener,noreferrer',
    );
    open.mockRestore();
    fireEvent.change(screen.getByLabelText(/Bot token/u), {
      target: { value: 'new-token' },
    });
    expect(onSecretsChange).toHaveBeenLastCalledWith({ botToken: 'new-token' });
    // Before a test has read the servers, the form says nothing about them.
    expect(screen.queryByText('Servers')).not.toBeInTheDocument();
  });

  it('lists the servers the last test found the bot in, or says there are none', async () => {
    const form = (servers: unknown) => (
      <DiscordConnectionForm
        mode='edit'
        connection={{
          ...connection,
          identity: { ...connection.identity, servers },
        }}
        settings={connection.settings}
        onSettingsChange={vi.fn()}
        secrets={{}}
        onSecretsChange={vi.fn()}
        secretsSet={['botToken']}
        capabilities={['messaging']}
        errors={{}}
        disabled={false}
      />
    );
    const { rerender } = await renderWithApp(
      form([
        { id: '100000000000000003', name: 'Acme server', icon: 'a1b2c3' },
        { id: '100000000000000004', name: 'Acme labs', icon: null },
      ]),
      {
        namespace: DISCORD_NS,
        plugins: [connections(), messaging(), discord()],
      },
    );
    expect(await screen.findByText('Servers')).toBeInTheDocument();
    expect(screen.getByText('Acme server')).toBeInTheDocument();
    // A server without an icon, or whose icon has not loaded, shows its initials as Discord does.
    const labs = screen.getByText('Acme labs').closest('li');
    expect(labs).toHaveTextContent(/^AlAcme labs$/u);
    // The invite link sits in the same block, under the servers rather than under a label of its own.
    expect(
      screen.getByRole('button', { name: 'Open Invite link' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Invite link')).not.toBeInTheDocument();
    rerender(form([]));
    expect(
      await screen.findByText(
        'Not in any server yet. Add the bot with the invite link below.',
      ),
    ).toBeInTheDocument();
  });

  it('follows the switches: notifications alone skip the chat steps and ask only for what posting needs', async () => {
    await renderWithApp(
      <DiscordConnectionForm
        mode='create'
        connection={connection}
        settings={connection.settings}
        onSettingsChange={vi.fn()}
        secrets={{}}
        onSecretsChange={vi.fn()}
        secretsSet={['botToken']}
        capabilities={['notifications']}
        errors={{}}
        disabled={false}
      />,
      {
        namespace: DISCORD_NS,
        plugins: [connections(), messaging(), discord()],
      },
    );
    expect(
      await screen.findByText(
        /allow it to Send Messages and Embed Links in the channels/u,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Message Content Intent/u),
    ).not.toBeInTheDocument();
    // The developer portal is a link inside the first step's sentence.
    expect(
      screen.getByRole('link', { name: 'Discord developer portal' }).closest('li')
        ?.textContent,
    ).toBe(
      'In the Discord developer portal, create an application; on its Bot page, choose Reset Token and copy the token.',
    );
    // View Channel, Send Messages and Embed Links.
    expect(screen.getByText(/permissions=19456/u)).toBeInTheDocument();
  });

  it('takes a webhook connection by its address, with where Discord gives it', async () => {
    const onSecretsChange = vi.fn();
    await renderWithApp(
      <DiscordWebhookConnectionForm
        mode='create'
        connection={null}
        settings={{}}
        onSettingsChange={vi.fn()}
        secrets={{}}
        onSecretsChange={onSecretsChange}
        secretsSet={[]}
        capabilities={[]}
        errors={{}}
        disabled={false}
      />,
      {
        namespace: DISCORD_NS,
        plugins: [connections(), messaging(), discord()],
      },
    );
    expect(
      await screen.findByText(/Integrations › Webhooks/u),
    ).toBeInTheDocument();
    const field = screen.getByLabelText(/Webhook URL/u);
    expect(field).toBeRequired();
    fireEvent.change(field, {
      target: { value: 'https://discord.com/api/webhooks/1/abc' },
    });
    expect(onSecretsChange).toHaveBeenLastCalledWith({
      webhookUrl: 'https://discord.com/api/webhooks/1/abc',
    });
  });
});
