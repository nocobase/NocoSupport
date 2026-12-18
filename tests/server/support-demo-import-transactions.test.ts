import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { userAdministrationServiceToken } from '@nocobase/app-plugin-authentication';
import { createAppTest } from '@nocobase/app-testing/server';
import { afterAll, beforeAll, expect, vi } from 'vitest';
import { supportDemoToken } from '../../server/providers/demo.js';
import { knowledgeSourcesRuntime } from '../../server/providers/support-knowledge-sources.js';
import { FetchRefused } from '../../server/support/knowledge-sources/fetch.js';
import { createStandaloneServer } from '../../server/standalone.js';

// The import creates all portal accounts through the application: it takes longer than the default.
vi.setConfig({ testTimeout: 120_000 });
vi.mock('../../server/support/demo/content/index.js', async (original) => {
  const actual =
    await original<
      typeof import('../../server/support/demo/content/index.js')
    >();
  const { accountStory } = await import('./fixtures/demo-account-story.js');
  return {
    ...actual,
    demoContent: {
      ...actual.demoContent,
      'zh-CN': accountStory(actual.demoContent['zh-CN']),
    },
  };
});

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    secrets: {
      keys: [
        {
          version: 1,
          key: 'c9f1a7e24b6d08f35e12ab7c4d9036e1f8a2c5b7d3e60f19a4c8b2e7d1f05a36',
        },
      ],
    },
  },
});
// The dataset starts syncing the vendor's documentation: here the sync fails at once rather than reaching the network.
beforeAll(() => {
  knowledgeSourcesRuntime.fetcher = {
    text: () => Promise.reject(new FetchRefused('FETCH_FAILED')),
  };
  knowledgeSourcesRuntime.pauseMs = 0;
});
afterAll(() => {
  knowledgeSourcesRuntime.fetcher = null;
  knowledgeSourcesRuntime.pauseMs = null;
});

test('the import sets each portal password in a transaction of its own', async ({
  app,
  testApp,
}) => {
  // Setting a password hashes it, which takes a busy server seconds. On SQLite a transaction holds the only connection,
  // so the customers' accounts made in one transaction kept every other job waiting past its 60 seconds during a
  // public demo's nightly reset.
  const accounts = app.container.resolve(userAdministrationServiceToken);
  const resets = new Map<unknown, number>();
  const withConnection = accounts.withConnection.bind(accounts);
  vi.spyOn(accounts, 'withConnection').mockImplementation((connection) => {
    const scoped = withConnection(connection);
    const resetPassword = scoped.resetPassword.bind(scoped);
    return Object.assign(Object.create(scoped) as typeof scoped, {
      resetPassword: (...args: Parameters<typeof scoped.resetPassword>) => {
        resets.set(connection, (resets.get(connection) ?? 0) + 1);
        return resetPassword(...args);
      },
    });
  });

  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const demo = app.container.resolve(supportDemoToken);
  await demo.generate({ actorId: admin.user.id, language: 'zh-CN' });

  expect((await demo.status(true)).status).toBe('present');
  const counts = [...resets.values()];
  expect(counts.reduce((sum, count) => sum + count, 0)).toBeGreaterThan(10);
  expect(Math.max(...counts)).toBe(1);
});
