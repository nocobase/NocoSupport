import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
  type TestSession,
} from '@nocobase/app-plugin-authentication/testing';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import {
  DEFAULT_FAVICON,
  DEFAULT_LOGO,
} from '../../client/lib/default-logo.js';
import { createStandaloneServer } from '../../server/standalone.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
  },
});

const json = (body: unknown, method = 'POST') => ({
  method,
  headers: {
    'content-type': 'application/json',
    origin: 'http://localhost',
    'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
  },
  body: JSON.stringify(body),
});

async function change(session: TestSession, values: Record<string, unknown>) {
  const { revision } = (
    await (await session.fetch('/config/appearance')).json()
  ).data;
  return session.fetch(
    '/config/appearance',
    json({ revision, ...values }, 'PATCH'),
  );
}

test('the NocoSupport logo and the tab icon are listed as the defaults', async ({
  app,
}) => {
  expect(app.config.get('client.app.logo')).toEqual(DEFAULT_LOGO);
  expect(app.config.get('client.app.favicon')).toBe(DEFAULT_FAVICON);
  for (const path of [...Object.values(DEFAULT_LOGO), DEFAULT_FAVICON])
    expect(existsSync(`public${path}`)).toBe(true);
});

test('Appearance is for whoever a role grants it: a seeded role does not, and reading is not changing', async ({
  app,
  testApp,
}) => {
  expect((await testApp.request('/config/appearance')).status).toBe(401);
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const { permissionSets } = app.container.resolve(authorizationToken);
  const roleFor = (key: string, actions: readonly string[]) =>
    permissionSets.create({
      key,
      grants: [
        {
          resource: { type: 'page', id: 'settings.appearance' },
          actions: [{ action: 'access' }],
        },
        {
          resource: { type: 'resource', id: 'config.appearance' },
          actions: actions.map((action) => ({ action })),
        },
      ],
    });
  await roleFor('brand-reader', ['read']);
  await roleFor('brand', ['read', 'manage']);

  const account = { username: 'brandcase', password: 'Member-test-123!' };
  const created = await admin.fetch(
    '/users',
    json({
      ...account,
      name: account.username,
      email: 'brandcase@example.test',
      roleScopes: { app: ['support-supervisor'] },
    }),
  );
  expect(created.status).toBe(201);
  const subject = {
    type: 'user' as const,
    id: String((await created.json()).data.id),
  };
  const colleague = await signIn(testApp, account);
  expect((await colleague.fetch('/config/appearance')).status).toBe(403);

  await permissionSets.assign({ subject, permissionSet: 'brand-reader' });
  expect((await change(colleague, { title: 'Acme' })).status).toBe(403);

  await permissionSets.assign({ subject, permissionSet: 'brand' });
  expect(
    (await change(colleague, { title: 'Acme', logoLight: '/assets/acme.svg' }))
      .status,
  ).toBe(200);
  expect(app.config.get('client.app.title')).toBe('Acme');
  expect(app.config.get('client.app.logo.light')).toBe('/assets/acme.svg');
  expect((await change(colleague, { logoLight: 'nowhere' })).status).toBe(400);
});

test('nothing but Appearance can be changed at runtime', async ({ app }) => {
  const editable = [
    ...app.config.items().filter((item) => item.editable),
    // Lists an administrator adds to, such as storage disks, mail providers and notification channels.
    ...app.config.namedEntries().filter((group) => group.writable),
  ].map(({ path }) => path);
  expect(editable).toContain('client.app.logo.light');
  expect(
    editable.filter(
      (path) => !path.startsWith('client.') && path !== 'i18n.defaultLocale',
    ),
  ).toEqual([]);
});

test('CLI access stays off: its page offers a switch, but the configuration alone decides it', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const { revision, enabled } = (
    await (await admin.fetch('/agents/cli/settings')).json()
  ).data;
  expect(enabled).toBe(false);
  const refused = await admin.fetch(
    '/agents/cli/settings',
    json({ revision, enabled: true }, 'PATCH'),
  );
  expect(await refused.json()).toMatchObject({
    error: { reason: 'CONFIG_PATH_NOT_WRITABLE' },
  });
  expect(app.config.get('agents.cli.enabled')).not.toBe(true);
});
