import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import { sampleDataToken } from '@nocobase/app-server/sample-data';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect, vi } from 'vitest';

import { supportDemoToken } from '../../server/providers/demo.js';
import { sampleDataLanguage } from '../../server/providers/support-sample-data.js';
import { knowledgeSourcesRuntime } from '../../server/providers/support-knowledge-sources.js';
import enUS from '../../server/support/demo/content/en-US.js';
import { FetchRefused } from '../../server/support/knowledge-sources/fetch.js';
import { createStandaloneServer } from '../../server/standalone.js';

// Support's sample data goes through NocoBase's sample data service (server/providers/support-sample-data.ts): a start
// with sample data enabled builds the demo story once, as the initial administrator, with the generator the Demo Mode
// dataset shares (.agents/rules/demo-data.md). The import writes a whole dataset.
vi.setConfig({ testTimeout: 300_000 });

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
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

// The dataset starts syncing any documentation source it lists: here no site is read.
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

test('chooses Chinese for a Chinese installation and English otherwise', () => {
  expect(sampleDataLanguage('zh-CN')).toBe('zh-CN');
  expect(sampleDataLanguage('zh-TW')).toBe('zh-CN');
  expect(sampleDataLanguage('en-US')).toBe('en-US');
  expect(sampleDataLanguage('ja-JP')).toBe('en-US');
  expect(sampleDataLanguage(undefined)).toBe('en-US');
});

test('builds the demo story once at install, owned by the initial administrator', async ({
  app,
}) => {
  const samples = app.container.resolve(sampleDataToken);
  expect(samples.registrations().map((entry) => entry.name)).toContain(
    'support/demo',
  );
  const demo = app.container.resolve(supportDemoToken);
  await demo.idle();
  const status = await demo.status(false);
  // English, the installation's default language.
  expect(status).toMatchObject({
    status: 'present',
    language: 'en-US',
    error: null,
  });
  expect(status.counts.tickets).toBe(enUS.tickets.length);

  // The administrator imported it: the story gives them tickets and makes them a supervisor.
  const query = app.container.resolve(databaseManagerToken).connection().query;
  const root = await query
    .selectFrom('user')
    .select('id')
    .where('username', '=', DEFAULT_ADMIN_CREDENTIALS.username)
    .executeTakeFirstOrThrow();
  expect(
    await query
      .selectFrom('tickets')
      .select('id')
      .where('ownerId', '=', String(root.id))
      .executeTakeFirst(),
  ).toBeDefined();

  // Recorded as run, so it is not built again.
  const again = await samples.run();
  expect(again.executed).not.toContain('support/demo');
  expect(again.failed).toEqual([]);
});

test('no permission set keeps the demo data settings item, gone with its page', async ({
  connection,
}) => {
  const row = await connection.query
    .selectFrom('authorizationPermissionSets')
    .select(['grants'])
    .where('key', '=', 'support-supervisor')
    .executeTakeFirst();
  let grants: unknown = row?.grants;
  while (typeof grants === 'string') grants = JSON.parse(grants);
  expect(JSON.stringify(grants)).not.toContain('support.demoData');
});
