import type {
  ConnectionRecord,
  ConnectionsService,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import type { MessagingService } from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WechatGateway, type WechatAccount } from '../../server/gateway.js';
import { DefaultWechatService } from '../../server/services/wechat.js';
import type { WechatGatewayInput } from '../../server/tokens.js';

// The business's `gateway` hook: a connection's gateway is the business's own when it answers one, and WeCom's
// otherwise. Nothing here may reach the network.

class LocalGateway extends WechatGateway {
  override signIn(): Promise<string> {
    return Promise.resolve('local-token');
  }
  override accounts(): Promise<WechatAccount[]> {
    return Promise.resolve([{ openKfId: 'wk-local', name: 'Help desk' }]);
  }
}

function connectionOf(id: string): OpenConnection {
  const now = new Date();
  return {
    id,
    platform: 'wechat',
    name: 'WeCom',
    enabled: true,
    settings: { corpId: 'ww-local' },
    identity: null,
    state: 'ok',
    lastError: null,
    checkedAt: null,
    failures: 0,
    pausedUntil: null,
    capabilities: ['messaging'],
    capabilityChecks: null,
    createdAt: now,
    updatedAt: now,
    secrets: { appSecret: 'local-secret' },
  };
}

function setup() {
  const saved = new Map([['c-1', connectionOf('c-1')]]);
  const connections = {
    get: (id: string) => {
      const found = saved.get(id);
      if (!found) return Promise.resolve(undefined);
      const { secrets: _secrets, ...record } = found;
      return Promise.resolve(record as ConnectionRecord);
    },
    open: (id: string) => Promise.resolve(saved.get(id)),
  } as unknown as ConnectionsService;
  return new DefaultWechatService({
    database: {} as DatabaseManager,
    connections: () => connections,
    messaging: () =>
      ({ addChannel: () => undefined }) as unknown as MessagingService,
    logger: { warn: () => undefined },
    options: {},
    nonTextNote: (_locale, type) => Promise.resolve(`[${type}]`),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the WeCom gateway hook', () => {
  it('makes WeCom’s gateway when the business gives none or answers undefined', () => {
    const service = setup();
    const input = { connectionId: null, corpId: 'ww', appSecret: 's' };
    expect(service.gatewayFor(input).constructor).toBe(WechatGateway);
    const asked: WechatGatewayInput[] = [];
    service.use({
      gateway: (given) => {
        asked.push(given);
        return undefined;
      },
    });
    expect(service.gatewayFor(input).constructor).toBe(WechatGateway);
    expect(asked).toEqual([input]);
  });

  it('uses the business’s gateway for checking credentials, the connection test and the channel', async () => {
    const fetch = vi.fn(() => Promise.reject(new Error('No network here.')));
    vi.stubGlobal('fetch', fetch);
    const service = setup();
    const asked: WechatGatewayInput[] = [];
    service.use({
      gateway: (input) => {
        asked.push(input);
        return new LocalGateway(input);
      },
    });
    await service.inspect({ corpId: 'ww-checked', appSecret: 'checked' });
    await expect(service.platform().test(connectionOf('c-1'))).resolves.toEqual(
      { identity: { corpId: 'ww-local', accounts: 1 } },
    );
    expect(await service.client('c-1')).toBeInstanceOf(LocalGateway);
    await expect(service.channel('c-1').accounts()).resolves.toEqual([
      { openKfId: 'wk-local', name: 'Help desk' },
    ]);
    expect(fetch).not.toHaveBeenCalled();
    expect(asked).toEqual([
      { connectionId: null, corpId: 'ww-checked', appSecret: 'checked' },
      { connectionId: 'c-1', corpId: 'ww-local', appSecret: 'local-secret' },
      { connectionId: 'c-1', corpId: 'ww-local', appSecret: 'local-secret' },
      { connectionId: 'c-1', corpId: 'ww-local', appSecret: 'local-secret' },
    ]);
  });
});
