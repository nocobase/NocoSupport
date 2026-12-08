import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { createTestI18nRuntime } from '@nocobase/i18n/testing';
import { describe, expect, it } from 'vitest';

import { FEISHU_NS } from '../../client/constants.js';
import { describeFeishuIdentity } from '../../client/identity.js';
import locales from '../../client/locales/index.js';

/** A connection whose last test kept `identity`, with `settings`. */
function connection(
  identity: Record<string, unknown> | null,
  settings: Record<string, unknown> = {},
): ConnectionView {
  return {
    id: 'c1',
    platform: 'feishu',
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
    namespaces: { [FEISHU_NS]: locales },
  });
  const t = runtime.getFixedT(FEISHU_NS, locale);
  return (key, options) => t(key, { ...options });
}

describe('Feishu identity line', () => {
  it("names the bot and counts its groups in the locale's plural forms", async () => {
    const en = await translator();
    expect(
      describeFeishuIdentity(
        connection({ name: 'NocoSupport', groups: [{ id: 'oc_1' }] }),
        en,
      ),
    ).toBe('NocoSupport · 1 group');
    expect(
      describeFeishuIdentity(
        connection({ name: 'NocoSupport', groups: [] }),
        en,
      ),
    ).toBe('NocoSupport · 0 groups');
    expect(
      describeFeishuIdentity(
        connection({ name: 'NocoSupport', groups: [{}, {}, {}, {}] }),
        await translator('zh-CN'),
      ),
    ).toBe('NocoSupport · 4 个群');
  });

  it('leaves out a count Feishu would not give, and says nothing before a test', async () => {
    const en = await translator();
    expect(
      describeFeishuIdentity(connection({ name: 'NocoSupport' }), en),
    ).toBe('NocoSupport');
    expect(
      describeFeishuIdentity(connection({ userId: 'ou_1' }), en),
    ).toBeNull();
    expect(describeFeishuIdentity(connection(null), en)).toBeNull();
  });
});
