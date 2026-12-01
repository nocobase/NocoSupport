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
  secretsSet: ['botToken', 'appToken'],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} satisfies ConnectionView;

describe('Slack connection form', () => {
  it('registers itself on the Connections page', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    await new SlackFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('slack')).toMatchObject({
      title: { key: 'connection.title', ns: SLACK_NS },
      defaultSettings: {},
    });
  });

  it('asks for both tokens, never shows them, and names the workspace once tested', async () => {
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
      { namespace: SLACK_NS, plugins: [connections(), slack()] },
    );
    expect(await screen.findByText('Bot token')).toBeInTheDocument();
    expect(screen.getByText('Slack apps')).toHaveAttribute(
      'href',
      'https://api.slack.com/apps',
    );
    expect(screen.getByText(/socket_mode_enabled/u)).toBeInTheDocument();
    expect(screen.getByText('Workspace: Our team')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('App-level token'), {
      target: { value: 'xapp-new' },
    });
    expect(onSecretsChange).toHaveBeenLastCalledWith({ appToken: 'xapp-new' });
  });
});
