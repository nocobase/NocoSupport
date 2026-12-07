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

import wechat, { WECHAT_NS, WechatConnectionForm } from '../../client/index.js';
import { WechatFormProvider } from '../../client/providers/index.js';

const connection = {
  id: 'c1',
  platform: 'wechat',
  name: 'WeCom',
  enabled: true,
  settings: { corpId: 'wwcorp' },
  identity: { corpId: 'wwcorp' },
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  capabilities: [],
  capabilityChecks: null,
  secretsSet: ['appSecret', 'callbackToken', 'encodingAesKey'],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} satisfies ConnectionView;

describe('WeCom connection form', () => {
  it('registers itself on the Connections page', async () => {
    const container = new ServiceContainer();
    const registry = new DefaultConnectionFormRegistry();
    container.singleton(connectionFormsToken, () => registry);
    await new WechatFormProvider({
      container,
    } as unknown as ClientApplication).boot();
    expect(registry.get('wechat')).toMatchObject({
      title: { key: 'connection.title', ns: WECHAT_NS },
      defaultSettings: { corpId: '' },
    });
  });

  it('edits the enterprise ID and takes the secrets without showing them', async () => {
    const onSettingsChange = vi.fn();
    const onSecretsChange = vi.fn();
    await renderWithApp(
      <WechatConnectionForm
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
      { namespace: WECHAT_NS, plugins: [connections(), wechat()] },
    );
    expect(await screen.findByText('App secret')).toBeInTheDocument();
    expect(screen.getByText('WeCom admin console')).toHaveAttribute(
      'href',
      'https://work.weixin.qq.com/wework_admin/frame',
    );
    const corp = screen.getByLabelText('Corp ID', { exact: false });
    expect(corp).toHaveValue('wwcorp');
    fireEvent.change(corp, { target: { value: 'wwother' } });
    expect(onSettingsChange).toHaveBeenLastCalledWith({ corpId: 'wwother' });
    fireEvent.change(
      screen.getByLabelText('Callback token', { exact: false }),
      {
        target: { value: 'tk' },
      },
    );
    expect(onSecretsChange).toHaveBeenLastCalledWith({ callbackToken: 'tk' });
  });
});
