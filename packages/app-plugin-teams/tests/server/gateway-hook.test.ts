import type {
  ConnectionRecord,
  ConnectionsService,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import type { MessagingService } from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TeamsGateway, type TeamsCredentials } from '../../server/gateway.js';
import { TeamsGraph, type FileConsent } from '../../server/graph.js';
import { DefaultTeamsService } from '../../server/services/teams.js';
import type { TeamsGatewayInput } from '../../server/tokens.js';

// The business's `gateway` and `graph` hooks: a connection's clients are the business's own when it answers one, and
// Microsoft's otherwise. Nothing here may reach the network.

const APP_ID = '11111111-2222-3333-4444-555555555555';
const TENANT = '66666666-7777-8888-9999-000000000000';

class LocalGateway extends TeamsGateway {
  override signIn(): Promise<string> {
    return Promise.resolve('local-token');
  }
  override post(): Promise<string> {
    return Promise.resolve('local-activity');
  }
}

class LocalGraph extends TeamsGraph {
  override hasConsent(): Promise<boolean> {
    return Promise.resolve(true);
  }
  override consent(): Promise<FileConsent> {
    return Promise.resolve('consented');
  }
}

const credentials = (input: TeamsGatewayInput): TeamsCredentials => ({
  appId: input.appId,
  appSecret: input.appSecret,
  tenantId: input.tenantId,
  multiTenant: input.multiTenant,
});

function connectionOf(id: string): OpenConnection {
  const now = new Date();
  return {
    id,
    platform: 'teams',
    name: 'Support bot',
    enabled: true,
    settings: { appId: APP_ID, tenantId: TENANT, multiTenant: true },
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
  const saved = new Map<string, OpenConnection>([['c-1', connectionOf('c-1')]]);
  const connections = {
    get: (id: string) => {
      const found = saved.get(id);
      if (!found) return Promise.resolve(undefined);
      const { secrets: _secrets, ...record } = found;
      return Promise.resolve(record as ConnectionRecord);
    },
    open: (id: string) => Promise.resolve(saved.get(id)),
  } as unknown as ConnectionsService;
  const service = new DefaultTeamsService({
    database: {} as DatabaseManager,
    connections: () => connections,
    messaging: () =>
      ({ addChannel: () => undefined }) as unknown as MessagingService,
    logger: { warn: () => undefined },
    endpoints: {},
    attachmentNote: () => Promise.resolve('[file]'),
  });
  return { service, saved };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the Teams gateway hooks', () => {
  it('makes Microsoft’s clients when the business gives none or answers undefined', () => {
    const { service } = setup();
    const given = {
      appId: APP_ID,
      appSecret: 'secret',
      tenantId: TENANT,
      multiTenant: false,
    };
    expect(service.gatewayFor(given).constructor).toBe(TeamsGateway);
    expect(service.graphFor(given).constructor).toBe(TeamsGraph);
    const asked: TeamsGatewayInput[] = [];
    service.use({
      gateway: (input) => {
        asked.push(input);
        return undefined;
      },
      graph: (input) => {
        asked.push(input);
        return undefined;
      },
    });
    expect(service.gatewayFor(given).constructor).toBe(TeamsGateway);
    expect(service.graphFor(given).constructor).toBe(TeamsGraph);
    expect(asked).toEqual([
      { ...given, connectionId: null },
      // Graph always signs in through the bot's own tenant.
      { ...given, multiTenant: false, connectionId: null },
    ]);
  });

  it('uses the business’s clients for checking credentials, the connection test and the channel', async () => {
    const fetch = vi.fn(() => Promise.reject(new Error('No network here.')));
    vi.stubGlobal('fetch', fetch);
    const { service } = setup();
    const asked: { kind: string; input: TeamsGatewayInput }[] = [];
    service.use({
      gateway: (input) => {
        asked.push({ kind: 'gateway', input });
        return new LocalGateway(credentials(input), {});
      },
      graph: (input) => {
        asked.push({ kind: 'graph', input });
        return new LocalGraph(credentials(input), {});
      },
    });
    await service.inspect({
      appId: APP_ID,
      appSecret: 'checked',
      tenantId: TENANT,
      multiTenant: false,
    });
    await expect(service.platform().test(connectionOf('c-1'))).resolves.toEqual(
      {
        identity: { appId: APP_ID, tenantId: TENANT, fileConsent: 'consented' },
      },
    );
    await expect(service.fileConsent('c-1')).resolves.toBe('consented');
    const channel = service.channel('c-1');
    const app = await channel.app();
    expect(await channel.gatewayOf(app!)).toBeInstanceOf(LocalGateway);
    expect(await channel.graphOf(app!)).toBeInstanceOf(LocalGraph);
    expect(fetch).not.toHaveBeenCalled();
    expect(asked.map(({ kind, input }) => [kind, input.connectionId])).toEqual([
      ['gateway', null],
      ['gateway', 'c-1'],
      // The channel keeps its Graph client while the connection is unchanged.
      ['graph', 'c-1'],
      ['gateway', 'c-1'],
    ]);
    expect(asked.at(-1)?.input).toMatchObject({
      appId: APP_ID,
      appSecret: 'local-secret',
      tenantId: TENANT,
      multiTenant: true,
    });
  });
});
