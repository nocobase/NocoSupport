import type {
  ConnectionRecord,
  ConnectionsService,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import type { MessagingService } from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ChannelError, type WhatsAppChannel } from '../../server/cloud-api.js';
import { DefaultWhatsappService } from '../../server/services/whatsapp.js';
import type { WhatsappGatewayInput } from '../../server/tokens.js';

// The business's `gateway` hook: a connection's Cloud API client is the business's own when it answers one, and Meta's
// otherwise. Nothing here may reach the network.

const local: WhatsAppChannel = {
  verify: () => false,
  media: () => Promise.reject(new ChannelError('local', false)),
  standing: () =>
    Promise.resolve({
      displayName: 'Help desk',
      displayPhone: '+1 555 0100',
      qualityRating: 'GREEN',
    }),
  send: () => Promise.resolve({ waMessageId: 'wamid.local' }),
};

function connectionOf(id: string): OpenConnection {
  const now = new Date();
  return {
    id,
    platform: 'whatsapp',
    name: 'WhatsApp',
    enabled: true,
    settings: { phoneNumberId: '1001' },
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
    secrets: { accessToken: 'local-token', appSecret: 'local-secret' },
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
  return new DefaultWhatsappService({
    database: {} as DatabaseManager,
    connections: () => connections,
    messaging: () =>
      ({ addChannel: () => undefined }) as unknown as MessagingService,
    logger: { warn: () => undefined },
    options: {},
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the WhatsApp gateway hook', () => {
  it('reaches Meta when the business gives none or answers undefined', async () => {
    const fetch = vi.fn(() => Promise.reject(new Error('No network here.')));
    vi.stubGlobal('fetch', fetch);
    const service = setup();
    const credentials = { accessToken: 'token', appSecret: 'secret' };
    await expect(service.inspect(credentials, '1001')).rejects.toMatchObject({
      reason: 'network',
    });
    const asked: WhatsappGatewayInput[] = [];
    service.use({
      gateway: (input) => {
        asked.push(input);
        return undefined;
      },
    });
    await expect(service.inspect(credentials, '1001')).rejects.toMatchObject({
      reason: 'network',
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(asked).toEqual([{ ...credentials, connectionId: null }]);
  });

  it('uses the business’s client for checking credentials, the connection test and the channel', async () => {
    const fetch = vi.fn(() => Promise.reject(new Error('No network here.')));
    vi.stubGlobal('fetch', fetch);
    const service = setup();
    const asked: WhatsappGatewayInput[] = [];
    service.use({
      gateway: (input) => {
        asked.push(input);
        return local;
      },
    });
    await expect(
      service.inspect({ accessToken: 'checked', appSecret: 's' }, '1001'),
    ).resolves.toMatchObject({ displayName: 'Help desk' });
    await expect(service.platform().test(connectionOf('c-1'))).resolves.toEqual(
      {
        identity: {
          name: 'Help desk',
          displayPhone: '+1 555 0100',
          qualityRating: 'GREEN',
        },
      },
    );
    const channel = service.channel('c-1');
    expect(await channel.cloudApiOf((await channel.app())!)).toBe(local);
    expect(fetch).not.toHaveBeenCalled();
    expect(asked).toEqual([
      { accessToken: 'checked', appSecret: 's', connectionId: null },
      {
        accessToken: 'local-token',
        appSecret: 'local-secret',
        connectionId: 'c-1',
      },
      {
        accessToken: 'local-token',
        appSecret: 'local-secret',
        connectionId: 'c-1',
      },
    ]);
  });
});
