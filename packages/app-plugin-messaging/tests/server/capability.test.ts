import {
  connectionPlatformsToken,
  connectionsToken,
  type ConnectionPlatform,
  type ConnectionPlatformRegistry,
  type ConnectionRecord,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server/tokens';
import { ServiceContainer } from '@nocobase/service-provider';
import { describe, expect, it } from 'vitest';

import { connectionMessagingSwitch } from '../../server/services/capability.js';

// The `messaging` switch as a connection saves it: only a platform that declares the capability can have it off.

function container(
  records: Record<string, Pick<ConnectionRecord, 'platform' | 'capabilities'>>,
  platforms: readonly Pick<ConnectionPlatform, 'id' | 'capabilities'>[],
): ServiceContainer {
  const services = new ServiceContainer();
  services.instance(connectionsToken, {
    get: (id: string) => Promise.resolve(records[id]),
  } as unknown as ConnectionsService);
  services.instance(connectionPlatformsToken, {
    get: (id: string) => platforms.find((platform) => platform.id === id),
  } as unknown as ConnectionPlatformRegistry);
  return services;
}

describe('connectionMessagingSwitch', () => {
  it('is off only when the platform declares messaging and the connection has it switched off', async () => {
    const off = connectionMessagingSwitch(
      container(
        {
          chatOff: { platform: 'chat', capabilities: [] },
          chatOn: { platform: 'chat', capabilities: ['messaging'] },
          plain: { platform: 'plain', capabilities: [] },
        },
        [{ id: 'chat', capabilities: [{ id: 'messaging' }] }, { id: 'plain' }],
      ),
    );
    await expect(off('chatOff')).resolves.toBe(true);
    await expect(off('chatOn')).resolves.toBe(false);
    await expect(off('plain')).resolves.toBe(false);
    await expect(off('missing')).resolves.toBe(false);
  });

  it('is never off without the connections plugin', async () => {
    await expect(
      connectionMessagingSwitch(new ServiceContainer())('any'),
    ).resolves.toBe(false);
  });
});
