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

import whatsapp, {
  WHATSAPP_NS,
  WhatsappConnectionForm,
} from '../../client/index.js';
import { WhatsappFormProvider } from '../../client/providers/index.js';

const connection = {
  id: 'c1',
  platform: 'whatsapp',
  name: 'Acme Support',
  enabled: true,
  settings: { phoneNumberId: '1000000001', wabaId: null },
  identity: { name: 'Acme Support', displayPhone: '+1 555 0100' },
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  capabilities: [],
  capabilityChecks: null,
  secretsSet: ['accessToken', 'appSecret', 'verifyToken'],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} satisfies ConnectionView;

describe('WhatsApp connection form', () => {
  it('registers itself on the Connections page', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    await new WhatsappFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('whatsapp')).toMatchObject({
      title: { key: 'connection.title', ns: WHATSAPP_NS },
      defaultSettings: { phoneNumberId: '', wabaId: null },
    });
  });

  it('shows the secrets as set, never their values, and edits the number and business account', async () => {
    const onSettingsChange = vi.fn();
    const onSecretsChange = vi.fn();
    await renderWithApp(
      <WhatsappConnectionForm
        mode='edit'
        connection={connection}
        settings={connection.settings}
        onSettingsChange={onSettingsChange}
        secrets={{}}
        onSecretsChange={onSecretsChange}
        secretsSet={connection.secretsSet}
        errors={{}}
        disabled={false}
      />,
      { namespace: WHATSAPP_NS, plugins: [connections(), whatsapp()] },
    );
    expect(await screen.findByText('Access token')).toBeInTheDocument();
    expect(screen.getByText('Meta’s developer dashboard')).toHaveAttribute(
      'href',
      'https://developers.facebook.com/apps',
    );
    expect(screen.getByText('Acme Support · +1 555 0100')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Phone number ID', { exact: false }),
    ).toHaveValue('1000000001');
    fireEvent.change(
      screen.getByLabelText('WhatsApp Business Account ID', { exact: false }),
      {
        target: { value: ' 2000000002 ' },
      },
    );
    expect(onSettingsChange).toHaveBeenLastCalledWith({
      phoneNumberId: '1000000001',
      wabaId: '2000000002',
    });
    fireEvent.change(screen.getByLabelText('App secret', { exact: false }), {
      target: { value: 'new-secret' },
    });
    expect(onSecretsChange).toHaveBeenLastCalledWith({
      appSecret: 'new-secret',
    });
  });
});
