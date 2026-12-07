import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { createTestI18nRuntime } from '@nocobase/i18n/testing';
import { describe, expect, it } from 'vitest';

import { GITHUB_NS } from '../../client/constants.js';
import { describeGithubIdentity } from '../../client/identity.js';
import locales from '../../client/locales/index.js';

/** A connection whose last test kept `identity`, with `settings`. */
function connection(
  identity: Record<string, unknown> | null,
  settings: Record<string, unknown> = {},
): ConnectionView {
  return {
    id: 'c1',
    platform: 'github',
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
    namespaces: { [GITHUB_NS]: locales },
  });
  const t = runtime.getFixedT(GITHUB_NS, locale);
  return (key, options) => t(key, { ...options });
}

describe('GitHub identity line', () => {
  it("gives the login and counts the repositories in the locale's plural forms", async () => {
    const en = await translator();
    const one = [{ fullName: 'acme/app', private: true }];
    expect(
      describeGithubIdentity(
        connection({ login: 'octocat', repositories: one }),
        en,
      ),
    ).toBe('octocat · 1 repository');
    expect(
      describeGithubIdentity(
        connection({ login: 'octocat', repositories: [...one, ...one] }),
        en,
      ),
    ).toBe('octocat · 2 repositories');
    expect(
      describeGithubIdentity(
        connection({ login: 'octocat', repositories: [...one, ...one] }),
        await translator('zh-CN'),
      ),
    ).toBe('octocat · 2 个仓库');
  });

  it('leaves out a count GitHub would not give, and says nothing before a test', async () => {
    const en = await translator();
    expect(describeGithubIdentity(connection({ login: 'octocat' }), en)).toBe(
      'octocat',
    );
    expect(
      describeGithubIdentity(connection({ repositories: [] }), en),
    ).toBeNull();
    expect(describeGithubIdentity(connection(null), en)).toBeNull();
  });
});
