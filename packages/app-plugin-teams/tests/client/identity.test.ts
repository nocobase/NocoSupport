import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { createTestI18nRuntime } from '@nocobase/i18n/testing';
import { describe, expect, it } from 'vitest';

import { TEAMS_NS } from '../../client/constants.js';
import { describeTeamsIdentity } from '../../client/identity.js';
import locales from '../../client/locales/index.js';

/** A connection whose last test kept `identity`, with `settings`. */
function connection(
  identity: Record<string, unknown> | null,
  settings: Record<string, unknown> = {},
): ConnectionView {
  return {
    id: 'c1',
    platform: 'teams',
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
    namespaces: { [TEAMS_NS]: locales },
  });
  const t = runtime.getFixedT(TEAMS_NS, locale);
  return (key, options) => t(key, { ...options });
}

describe('Teams identity line', () => {
  const identity = {
    appId: '1b2c3d4e-0000-4000-8000-000000000001',
    tenantId: '9f8e7d6c-0000-4000-8000-000000000002',
    fileConsent: 'granted',
  };

  it('shortens the app id and the tenant', async () => {
    expect(describeTeamsIdentity(connection(identity), await translator())).toBe(
      '1b2c3d4e… · tenant 9f8e7d6c…',
    );
    expect(
      describeTeamsIdentity(connection(identity), await translator('zh-CN')),
    ).toBe('1b2c3d4e… · 租户 9f8e7d6c…');
  });

  it('leaves out a missing tenant, and says nothing before a test', async () => {
    const en = await translator();
    expect(
      describeTeamsIdentity(connection({ appId: identity.appId }), en),
    ).toBe('1b2c3d4e…');
    expect(
      describeTeamsIdentity(connection({ tenantId: identity.tenantId }), en),
    ).toBeNull();
    expect(describeTeamsIdentity(connection(null), en)).toBeNull();
  });
});
