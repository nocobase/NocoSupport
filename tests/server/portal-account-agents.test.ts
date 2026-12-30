import { readFile } from 'node:fs/promises';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';

import type { QualityManifest } from '../../server/test-data/quality/seed.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

// The quality dataset supplies colleagues and customer portal accounts on their real paths (portal access turned on
// for a contact), which is what these checks need.
const origin = 'http://127.0.0.1:13998';
const password = 'portal-agents-test-password';
const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: {
      publicOrigin: origin,
      testData: 'quality',
      testDataPassword: password,
    },
    auth: {
      secret: 'test-auth-secret-at-least-32-characters',
      trustedOrigins: [origin, 'http://localhost'],
    },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

// What a signed-in person of any kind was answered, or the plugin's own refusal: none of it is a customer's.
const STAFF_PATHS = [
  '/swagger',
  '/cli/manifest',
  '/notificationInApp/messages',
  '/apiKeys',
  '/apiKeys/scopeOptions',
  '/approvals',
  '/supportNavigationCounts',
  '/tickets',
  '/agents/models',
  '/agents/chatAgents',
  '/agents/chatSettings',
  '/agents/agentNames',
  '/agents/conversations',
];

test('keeps customer portal accounts to the portal, and out of the sharing directory', async ({
  app,
  testApp,
}) => {
  const manifest = JSON.parse(
    await readFile(app.paths.storage('quality/manifest.json'), 'utf8'),
  ) as QualityManifest;
  const identity = (key: string) =>
    manifest.identities.find((i) => i.key === key)!;
  const session = (key: string) =>
    signIn(testApp, { email: identity(key).signIn.email, password });
  const customer = await session('customer');
  const agent = await session('agent');

  for (const path of STAFF_PATHS) {
    const refused = await customer.fetch(path);
    expect(refused.status, `customer ${path}`).toBe(403);
    expect(
      ((await refused.json()) as { error?: { reason?: string } }).error?.reason,
    ).toBe('PORTAL_ACCOUNT_NOT_ALLOWED');
    // A colleague is not stopped by the guard; whatever the route answers, it is not this refusal.
    const allowed = await agent.fetch(path);
    expect(
      allowed.status === 403 &&
        ((await allowed.json()) as { error?: { reason?: string } }).error
          ?.reason === 'PORTAL_ACCOUNT_NOT_ALLOWED',
      `agent ${path}`,
    ).toBe(false);
  }
  // Starting a conversation is refused before the plugin sees it.
  const started = await customer.fetch('/agents/conversations', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify({ source: 'support-ticket' }),
  });
  expect(started.status).toBe(403);
  // The portal itself still answers the customer.
  expect((await customer.fetch('/portal/me')).status).toBe(200);
  // As does what its pages ask for around it.
  for (const path of [
    '/portal/session',
    '/authorization/permissions',
    '/users/me/preferences',
    '/i18n/locales',
    '/uploadPolicy',
    '/healthz',
  ])
    expect((await customer.fetch(path)).status, `customer ${path}`).toBe(200);

  // The people a conversation can be shared with are colleagues only.
  const people = app.container.resolve(agentsToken).people;
  const connection = app.container.resolve(databaseManagerToken).connection();
  const listed = new Set((await people.list(connection)).map((p) => p.id));
  for (const { key, id, role } of manifest.identities)
    expect(listed.has(id), `${key} listed`).toBe(role !== 'customer');
  // Nor does searching them by name or id find a customer.
  for (const { key, id, role } of manifest.identities) {
    const found = await people.search(connection, { id, offset: 0, limit: 5 });
    expect(
      found.map((person) => person.id),
      `${key} by id`,
    ).toEqual(role === 'customer' ? [] : [id]);
  }
  const everyone = await people.list(connection);
  const named = everyone[0]!;
  const byName = await people.search(connection, {
    q: named.name.toUpperCase(),
    offset: 0,
    limit: everyone.length,
  });
  expect(byName.map((person) => person.id)).toContain(named.id);
  expect(byName.every((person) => listed.has(person.id))).toBe(true);
  expect(await people.search(connection, { offset: 1, limit: 1 })).toEqual(
    everyone.slice(1, 2),
  );
  expect((await people.names(connection, [])).size).toBe(0);
  expect((await people.inactive(connection, [])).size).toBe(0);
}, 120_000);
