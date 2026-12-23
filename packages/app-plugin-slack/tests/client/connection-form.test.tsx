import connections, {
  connectionFormsToken,
  DefaultConnectionFormRegistry,
  type ConnectionView,
} from '@nocobase/app-plugin-connections/client';
import messaging, {
  DefaultMessagingPlatformRegistry,
  messagingPlatformsToken,
} from '@nocobase/app-plugin-messaging/client';
import notification, {
  createNotificationChannelTypeRegistry,
  notificationChannelTypesToken,
} from '@nocobase/app-plugin-notification/client';
import { renderWithApp } from '@nocobase/app-testing/client';
import { ServiceContainer } from '@nocobase/service-provider';
import type { ClientApplication } from '@nocobase/app-client';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import slack, { SLACK_NS, SlackConnectionForm } from '../../client/index.js';
import { SlackFormProvider } from '../../client/providers/index.js';

const connection = {
  id: 'c1',
  platform: 'slack',
  name: 'Support',
  enabled: true,
  settings: {},
  identity: { userId: 'UBOT', name: 'support-bot', teamName: 'Our team' },
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  capabilities: [],
  capabilityChecks: null,
  secretsSet: ['botToken', 'appToken'],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} satisfies ConnectionView;

describe('Slack connection form', () => {
  it('registers itself on the Connections page and names its threads for messaging', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    const platforms = new DefaultMessagingPlatformRegistry();
    container.singleton(messagingPlatformsToken, () => platforms);
    const channelTypes = createNotificationChannelTypeRegistry();
    container.singleton(notificationChannelTypesToken, () => channelTypes);
    await new SlackFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('slack')).toMatchObject({
      title: { key: 'connection.title', ns: SLACK_NS },
      defaultSettings: {},
      account: { key: 'connection.account', ns: SLACK_NS },
      runs: false,
    });
    // Messaging pages call threads what Slack calls them.
    expect(platforms.get('slack')).toEqual({
      platform: 'slack',
      thread: { key: 'messaging.thread', ns: SLACK_NS },
    });
    // The notification settings page calls its channels what the Connections page calls the platform.
    expect(channelTypes.get('slack')).toMatchObject({
      title: { key: 'connection.title', ns: SLACK_NS },
    });
  });

  it('asks for both tokens and never shows them', async () => {
    const onSecretsChange = vi.fn();
    await renderWithApp(
      <SlackConnectionForm
        mode='edit'
        connection={connection}
        settings={connection.settings}
        onSettingsChange={vi.fn()}
        secrets={{}}
        onSecretsChange={onSecretsChange}
        secretsSet={['botToken', 'appToken']}
        errors={{}}
        disabled={false}
      />,
      { namespace: SLACK_NS, plugins: [connections(), messaging(), notification(), slack()] },
    );
    expect(await screen.findByText('Bot token')).toBeInTheDocument();
    expect(screen.getByText('Slack apps')).toHaveAttribute(
      'href',
      'https://api.slack.com/apps',
    );
    expect(screen.getByText(/socket_mode_enabled/u)).toBeInTheDocument();
    fireEvent.change(
      screen.getByLabelText('App-level token', { exact: false }),
      {
        target: { value: 'xapp-new' },
      },
    );
    expect(onSecretsChange).toHaveBeenLastCalledWith({ appToken: 'xapp-new' });
    // Before a test has read the channels, the form says nothing about them.
    expect(screen.queryByText('Channels')).not.toBeInTheDocument();
  });

  it('lists the channels the last test found the bot in, or says there are none', async () => {
    const form = (channels: unknown) => (
      <SlackConnectionForm
        mode='edit'
        connection={{
          ...connection,
          identity: { ...connection.identity, channels },
        }}
        settings={connection.settings}
        onSettingsChange={vi.fn()}
        secrets={{}}
        onSecretsChange={vi.fn()}
        secretsSet={['botToken', 'appToken']}
        errors={{}}
        disabled={false}
      />
    );
    const { rerender } = await renderWithApp(
      form([
        { id: 'C1', name: 'support', private: false },
        { id: 'C2', name: 'vip-support', private: true },
      ]),
      { namespace: SLACK_NS, plugins: [connections(), messaging(), notification(), slack()] },
    );
    expect(await screen.findByText('Channels')).toBeInTheDocument();
    expect(screen.getByText('support')).toBeInTheDocument();
    expect(screen.getByText('vip-support')).toBeInTheDocument();
    rerender(form([]));
    expect(
      await screen.findByText(
        'Not in any channel yet. Invite the bot by typing /invite and its name in a channel, then save or test the connection.',
      ),
    ).toBeInTheDocument();
  });
});
