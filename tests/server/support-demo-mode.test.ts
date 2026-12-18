import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { afterAll, beforeAll, expect, vi } from 'vitest';

import { supportDemoToken } from '../../server/providers/demo.js';
import { knowledgeSourcesRuntime } from '../../server/providers/support-knowledge-sources.js';
import { FetchRefused } from '../../server/support/knowledge-sources/fetch.js';
import { createStandaloneServer } from '../../server/standalone.js';

// A public demo deployment (Demo Mode, .agents/rules/demo-data.md): the plugin imports, clears and resets the dataset
// sample data builds, and refuses the visitors' writes.
vi.setConfig({ testTimeout: 240_000 });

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
    demoMode: { enabled: true },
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

// The dataset starts syncing the vendor's documentation: here no site is read.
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

type Session = Awaited<ReturnType<typeof signIn>>;

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
) {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : undefined) as Record<string, any>,
  };
}

/** Waits for the plugin's operation to end, answering its last status. */
async function settled(admin: Session): Promise<Record<string, any>> {
  for (let attempt = 0; attempt < 400; attempt++) {
    const { body } = await send(admin, 'GET', '/demoMode/data');
    if (!body.data.operation) return body.data;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('The demo operation did not end.');
}

test('Demo Mode imports, refuses writes and clears the support dataset', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const demo = app.container.resolve(supportDemoToken);
  expect((await send(admin, 'GET', '/demoMode/status')).body.data).toEqual({
    enabled: true,
  });

  const imported = await send(admin, 'POST', '/demoMode/data/import', {
    language: 'zh-CN',
  });
  expect(imported.status).toBeLessThan(300);
  const afterImport = await settled(admin);
  expect(afterImport.failure ?? null).toBeNull();
  expect(afterImport.present).toBe(true);
  const tickets = await send(admin, 'GET', '/tickets?view=all');
  expect(tickets.body.meta.total).toBeGreaterThan(0);
  // The application's own demo state follows the plugin's.
  expect((await demo.status(true)).status).toBe('present');

  // The agents are on, on the plugin's simulated model: a public demo has no model of its own.
  const agent = (await send(admin, 'GET', '/supportSettings/agent')).body.data;
  expect(agent.values.enabled).toBe(true);
  expect(agent.values.model?.model).toBe('demo-chat');

  // The header's account switcher lists staff; customer portal accounts stay out of it.
  const switcher = (await send(admin, 'GET', '/demoMode/accounts')).body
    .data as { username: string; role: string }[];
  expect(switcher.some((account) => account.role)).toBe(true);
  expect(switcher.every((account) => account.role)).toBe(true);
  expect(
    switcher.some((account) => account.username.endsWith('.demo.example')),
  ).toBe(false);

  // A visitor's change is refused, the administrator's too.
  const ticket = (
    await send(admin, 'GET', `/tickets/${tickets.body.data[0].id}`)
  ).body.data;
  const edit = await send(admin, 'PATCH', `/tickets/${ticket.id}`, {
    priority: ticket.priority === 'low' ? 'high' : 'low',
    version: ticket.version,
  });
  expect(edit.status).toBe(400);
  expect(JSON.stringify(edit.body)).toContain('DEMO_READ_ONLY');

  // The Knowledge page's index status is a read and stays open in Demo Mode (the knowledge plugin reads it without its
  // indexing lock since 0.1.0-beta.29; earlier, the lock's write was refused and the page showed its refresh error).
  for (const scope of ['help', 'internal']) {
    const index = await send(
      admin,
      'GET',
      `/knowledge/indexing?scope=${scope}&scopeId=`,
    );
    expect(index.status).toBe(200);
  }

  const cleared = await send(admin, 'POST', '/demoMode/data/clear');
  expect(cleared.status).toBeLessThan(300);
  const afterClear = await settled(admin);
  expect(afterClear.failure ?? null).toBeNull();
  expect(afterClear.present).toBe(false);
  expect((await send(admin, 'GET', '/tickets?view=all')).body.meta.total).toBe(
    0,
  );
  expect((await demo.status(true)).status).toBe('none');

  // Clearing again finds nothing to remove and still succeeds.
  await send(admin, 'POST', '/demoMode/data/clear');
  expect((await settled(admin)).failure ?? null).toBeNull();
});
