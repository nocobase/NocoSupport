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

import jira, { JIRA_NS, JiraConnectionForm } from '../../client/index.js';
import { JiraFormProvider } from '../../client/providers/index.js';

const connection = {
  id: 'c1',
  platform: 'jira',
  name: 'Jira',
  enabled: true,
  settings: { site: 'https://acme.atlassian.net', email: 'bot@acme.test' },
  identity: { login: 'bot@acme.test' },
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

describe('Jira connection form', () => {
  it('registers itself on the Connections page', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    await new JiraFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('jira')).toMatchObject({
      title: { key: 'connection.title', ns: JIRA_NS },
      defaultSettings: { site: '', email: '' },
    });
  });

  it('edits the site and email, shows which secrets are set and names the webhook address', async () => {
    const onSettingsChange = vi.fn();
    const onSecretsChange = vi.fn();
    await renderWithApp(
      <JiraConnectionForm
        mode='edit'
        connection={connection}
        settings={connection.settings}
        onSettingsChange={onSettingsChange}
        secrets={{}}
        onSecretsChange={onSecretsChange}
        secretsSet={['token']}
        errors={{ 'settings.email': 'Not an email.' }}
        disabled={false}
      />,
      { namespace: JIRA_NS, plugins: [connections(), jira()] },
    );
    expect(await screen.findByText('API token')).toBeInTheDocument();
    expect(
      screen.getByText(/\/api\/connections\/c1\/webhook/u),
    ).toBeInTheDocument();
    expect(screen.getByText('Not an email.')).toBeInTheDocument();
    const site = screen.getByLabelText('Site', { exact: false });
    expect(site).toHaveValue('https://acme.atlassian.net');
    fireEvent.change(site, { target: { value: 'noco.atlassian.net' } });
    expect(onSettingsChange).toHaveBeenLastCalledWith({
      ...connection.settings,
      site: 'noco.atlassian.net',
    });
    fireEvent.change(
      screen.getByLabelText('Webhook secret', { exact: false }),
      {
        target: { value: 'shh' },
      },
    );
    expect(onSecretsChange).toHaveBeenLastCalledWith({ webhookSecret: 'shh' });
  });
});
