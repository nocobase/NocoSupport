import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { createTestI18nRuntime } from '@nocobase/i18n/testing';
import { describe, expect, it } from 'vitest';

import { DISCORD_NS } from '../../client/constants.js';
import {
  describeDiscordIdentity,
  describeDiscordWebhookIdentity,
} from '../../client/identity.js';
import locales from '../../client/locales/index.js';

/** A connection whose last test kept `identity`, with `settings`. */
function connection(
  identity: Record<string, unknown> | null,
  settings: Record<string, unknown> = {},
): ConnectionView {
  return {
    id: 'c1',
    platform: 'discord',
    name: 'Support',
    enabled: true,
    settings,
    identity,
    capabilities: [],
    capabilityChecks: null,
    state: 'ok',
    lastError: null,
    checkedAt: '2026-12-01T00:00:00.000Z',
    failures: 0,
    pausedUntil: null,
    secretsSet: [],
    platformRegistered: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

/** This plugin's own translations in `locale`, through the runtime an application uses, plurals included. */
async function translator(
  locale = 'en-US',
): Promise<(key: string, options?: Record<string, unknown>) => string> {
  const runtime = await createTestI18nRuntime({
    locale,
    namespaces: { [DISCORD_NS]: locales },
  });
  const t = runtime.getFixedT(DISCORD_NS, locale);
  return (key, options) => t(key, { ...options });
}

describe('Discord identity line', () => {
  it("names the bot and counts its servers in each locale's plural forms", async () => {
    const en = await translator();
    expect(
      describeDiscordIdentity(
        connection({ name: 'NocoSupport', servers: [{ id: '1' }] }),
        en,
      ),
    ).toBe('NocoSupport · 1 server');
    expect(
      describeDiscordIdentity(
        connection({ name: 'NocoSupport', servers: [{}, {}, {}] }),
        en,
      ),
    ).toBe('NocoSupport · 3 servers');
    expect(
      describeDiscordIdentity(
        connection({ name: 'NocoSupport', servers: [{}, {}, {}] }),
        await translator('zh-CN'),
      ),
    ).toBe('NocoSupport · 3 个服务器');
    expect(
      describeDiscordIdentity(
        connection({ name: 'NocoSupport', servers: [{}, {}, {}, {}, {}] }),
        await translator('ru-RU'),
      ),
    ).toBe('NocoSupport · 5 серверов');
  });

  it('leaves out a count Discord would not give, and says nothing before a test', async () => {
    const en = await translator();
    expect(
      describeDiscordIdentity(connection({ name: 'NocoSupport' }), en),
    ).toBe('NocoSupport');
    expect(describeDiscordIdentity(connection({ servers: [] }), en)).toBeNull();
    expect(describeDiscordIdentity(connection(null), en)).toBeNull();
  });

  it("names a webhook connection's webhook and its channel, and nothing before a test", async () => {
    const en = await translator();
    expect(
      describeDiscordWebhookIdentity(
        connection({
          name: ' Release notes ',
          channelId: '100000000000000013',
          guildId: '100000000000000014',
        }),
        en,
      ),
    ).toBe('Release notes');
    expect(
      describeDiscordWebhookIdentity(
        connection({ name: 'Captain Hook', channelName: 'general' }),
        en,
      ),
    ).toBe('Captain Hook · #general');
    expect(
      describeDiscordWebhookIdentity(connection({ name: null }), en),
    ).toBeNull();
    expect(describeDiscordWebhookIdentity(connection(null), en)).toBeNull();
  });
});
