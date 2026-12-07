import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { createTestI18nRuntime } from '@nocobase/i18n/testing';
import { describe, expect, it } from 'vitest';

import { WECHAT_NS } from '../../client/constants.js';
import { describeWechatIdentity } from '../../client/identity.js';
import locales from '../../client/locales/index.js';

/** A connection whose last test kept `identity`, with `settings`. */
function connection(
  identity: Record<string, unknown> | null,
  settings: Record<string, unknown> = {},
): ConnectionView {
  return {
    id: 'c1',
    platform: 'wechat',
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
    namespaces: { [WECHAT_NS]: locales },
  });
  const t = runtime.getFixedT(WECHAT_NS, locale);
  return (key, options) => t(key, { ...options });
}

describe('WeCom identity line', () => {
  it('gives the Corp ID and counts the customer service accounts', async () => {
    const en = await translator();
    expect(
      describeWechatIdentity(connection({ corpId: 'ww01', accounts: 1 }), en),
    ).toBe('ww01 · 1 customer service account');
    expect(
      describeWechatIdentity(connection({ corpId: 'ww01', accounts: 2 }), en),
    ).toBe('ww01 · 2 customer service accounts');
    expect(
      describeWechatIdentity(
        connection({ corpId: 'ww01', accounts: 2 }),
        await translator('zh-CN'),
      ),
    ).toBe('ww01 · 2 个客服账号');
  });

  it('leaves out a count WeCom would not give, and says nothing before a test', async () => {
    const en = await translator();
    expect(describeWechatIdentity(connection({ corpId: 'ww01' }), en)).toBe(
      'ww01',
    );
    expect(describeWechatIdentity(connection({ accounts: 2 }), en)).toBeNull();
    expect(describeWechatIdentity(connection(null), en)).toBeNull();
  });
});
