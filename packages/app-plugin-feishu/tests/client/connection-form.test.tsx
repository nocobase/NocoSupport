import connections, {
  connectionFormsToken,
  DefaultConnectionFormRegistry,
  type ConnectionView,
} from '@nocobase/app-plugin-connections/client';
import notification, {
  createNotificationChannelTypeRegistry,
  notificationChannelTypesToken,
} from '@nocobase/app-plugin-notification/client';
import { renderWithApp } from '@nocobase/app-testing/client';
import { ServiceContainer } from '@nocobase/service-provider';
import type { ClientApplication } from '@nocobase/app-client';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import feishu, { FEISHU_NS, FeishuConnectionForm } from '../../client/index.js';
import { FeishuFormProvider } from '../../client/providers/index.js';

const connection = {
  id: 'c1',
  platform: 'feishu',
  name: 'Support Bot',
  enabled: true,
  settings: { appId: 'cli_test', domain: 'lark' },
  identity: { userId: 'ou_bot', name: 'Support Bot' },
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

describe('Feishu connection form', () => {
  it('registers itself on the Connections page', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    const channelTypes = createNotificationChannelTypeRegistry();
    container.singleton(notificationChannelTypesToken, () => channelTypes);
    await new FeishuFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('feishu')).toMatchObject({
      title: { key: 'connection.title', ns: FEISHU_NS },
      defaultSettings: { appId: '', domain: 'feishu' },
      account: { key: 'connection.account', ns: FEISHU_NS },
      runs: false,
    });
    // The notification settings page calls its channels what the Connections page calls the platform.
    expect(channelTypes.get('feishu')).toMatchObject({
      title: { key: 'connection.title', ns: FEISHU_NS },
    });
  });

  it('shows the secret as set, never its value, edits the App ID and links the edition’s console', async () => {
    const onSettingsChange = vi.fn();
    const onSecretsChange = vi.fn();
    await renderWithApp(
      <FeishuConnectionForm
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
      { namespace: FEISHU_NS, plugins: [connections(), notification(), feishu()] },
    );
    expect(await screen.findByText('App Secret')).toBeInTheDocument();
    expect(screen.getByText('developer console')).toHaveAttribute(
      'href',
      'https://open.larksuite.com/app',
    );
    const appId = screen.getByLabelText('App ID', { exact: false });
    expect(appId).toHaveValue('cli_test');
    fireEvent.change(appId, { target: { value: 'cli_other' } });
    expect(onSettingsChange).toHaveBeenLastCalledWith({
      appId: 'cli_other',
      domain: 'lark',
    });
    fireEvent.change(screen.getByLabelText('App Secret', { exact: false }), {
      target: { value: 'new-secret' },
    });
    expect(onSecretsChange).toHaveBeenLastCalledWith({
      appSecret: 'new-secret',
    });
    // Before a test has read the groups, the form says nothing about them.
    expect(screen.queryByText('Groups')).not.toBeInTheDocument();
  });

  it('lists the groups the last test found the bot in, or says there are none', async () => {
    const form = (groups: unknown) => (
      <FeishuConnectionForm
        mode='edit'
        connection={{
          ...connection,
          identity: { ...connection.identity, groups },
        }}
        settings={connection.settings}
        onSettingsChange={vi.fn()}
        secrets={{}}
        onSecretsChange={vi.fn()}
        secretsSet={['appSecret']}
        errors={{}}
        disabled={false}
      />
    );
    const { rerender } = await renderWithApp(
      form([
        {
          id: 'oc_acme',
          name: 'Acme support',
          avatar: 'https://example.com/acme.png',
        },
        { id: 'oc_labs', name: 'Acme labs', avatar: null },
      ]),
      { namespace: FEISHU_NS, plugins: [connections(), notification(), feishu()] },
    );
    expect(await screen.findByText('Groups')).toBeInTheDocument();
    expect(screen.getByText('Acme support')).toBeInTheDocument();
    // A group without an avatar, or whose avatar has not loaded, shows its initials.
    expect(screen.getByText('Acme labs').closest('li')).toHaveTextContent(
      /^AlAcme labs$/u,
    );
    rerender(form([]));
    expect(
      await screen.findByText(
        'Not in any group yet. Add the bot in a group’s settings under Bots, then save or test the connection.',
      ),
    ).toBeInTheDocument();
  });
});
