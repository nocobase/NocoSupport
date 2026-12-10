import { randomUUID } from 'node:crypto';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { mailServiceToken } from '@nocobase/app-plugin-mail/server';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect, vi } from 'vitest';
import { supportMailServersToken } from '../../server/providers/support-mail.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import { send } from '../helpers/support-mail-world.js';

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    // What a fresh config.yml says: the servers must still appear over an explicit empty map.
    mail: { providers: {} },
  },
});

// As the delete dialog sends it: no operation key, and no body to read back.
const remove = (session: Awaited<ReturnType<typeof signIn>>, id: string) =>
  session.fetch(`/supportMailServers/${id}`, {
    method: 'DELETE',
    headers: { origin: 'http://localhost' },
  });

const input = {
  name: 'Example Mail',
  imapHost: 'imap.example.test',
  imapPort: 993,
  imapSecure: true,
  smtpHost: 'smtp.example.test',
  smtpPort: 465,
  smtpSecure: true,
  sentCopyMode: 'client',
};

type Providers = Record<
  string,
  { enabled?: boolean; imap?: { host: string }; sentCopyMode?: string }
>;

test('only those allowed to connect mailboxes reach mail servers', async ({
  testApp,
  request,
}) => {
  expect(findUndeclaredApiRoutes(testApp.application)).toEqual([]);
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const username = `ordinary${randomUUID().slice(0, 8)}`;
  await send(admin, 'POST', '/users', {
    username,
    email: `${username}@example.test`,
    name: 'Ordinary',
    password: 'Support-test-123!',
    roleScopes: { app: [] },
  });
  const ordinary = await signIn(testApp, {
    username,
    password: 'Support-test-123!',
  });
  for (const [method, path] of [
    ['GET', '/supportMailServers'],
    ['POST', '/supportMailServers'],
    ['PUT', '/supportMailServers/missing'],
    ['DELETE', '/supportMailServers/missing'],
    ['GET', '/supportMailboxes/detect?domain=gmail.com'],
  ] as const) {
    const body = method === 'GET' ? undefined : input;
    expect({ path, status: (await request(path, { method })).status }).toEqual({
      path,
      status: 401,
    });
    expect({
      path,
      status: (await send(ordinary, method, path, body)).status,
    }).toEqual({ path, status: 403 });
  }
});

test('a server works at once, as Mail reads it, and changes apply without a restart', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const config = testApp.application.config;
  const providers = () =>
    config.get<{ providers: Providers }>('mail')!.providers;
  const mail = testApp.application.container.resolve(mailServiceToken);

  const created = await send(admin, 'POST', '/supportMailServers', input);
  expect(created.status).toBe(200);
  const { id, key } = created.body.data;
  expect(key).toBe('imap-example-test');
  expect(providers()[key]).toMatchObject({
    type: 'imap-smtp',
    enabled: true,
    imap: { host: 'imap.example.test', port: 993, secure: true },
    smtp: { host: 'smtp.example.test', port: 465, secure: true },
    sentCopyMode: 'client',
  });
  expect(
    (await mail.listProviders()).find((p) => p.name === key),
  ).toMatchObject({ type: 'imap-smtp', configured: true });

  // A second server on the same host gets its own provider name.
  const second = await send(admin, 'POST', '/supportMailServers', input);
  expect(second.body.data.key).toBe('imap-example-test-2');

  const changed = await send(admin, 'PUT', `/supportMailServers/${id}`, {
    ...input,
    imapHost: 'imap2.example.test',
    sentCopyMode: 'server',
  });
  expect(changed.status).toBe(200);
  // The provider name stays: connected accounts store it.
  expect(changed.body.data.key).toBe(key);
  expect(providers()[key]?.imap?.host).toBe('imap2.example.test');
  expect(providers()[key]?.sentCopyMode).toBe('server');

  // In use: refused, and it keeps working.
  const managed = vi.spyOn(mail, 'listManagedAccounts');
  managed.mockResolvedValueOnce([{ provider: { name: key } }] as never);
  const refused = await remove(admin, id);
  expect(refused.status).toBe(400);
  expect(await refused.text()).toContain('MAIL_SERVER_IN_USE');
  expect(providers()[key]?.enabled).toBe(true);

  managed.mockResolvedValueOnce([]);
  const removed = await remove(admin, id);
  expect(removed.status).toBe(204);
  expect(providers()[key]?.enabled).toBe(false);
  expect((await mail.listProviders()).some((p) => p.name === key)).toBe(false);
  managed.mockRestore();

  const missing = await send(admin, 'PUT', `/supportMailServers/${id}`, input);
  expect(missing.status).toBe(404);

  await remove(admin, second.body.data.id);
});

test('another process picks up what this one saved when it refreshes', async ({
  testApp,
}) => {
  const container = testApp.application.container;
  const servers = container.resolve(supportMailServersToken);
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const created = await send(admin, 'POST', '/supportMailServers', {
    ...input,
    imapHost: 'imap.refresh.test',
  });
  const { id, key } = created.body.data;
  // As another process would see it: changed in the table, not through this process's route.
  await container
    .resolve(databaseManagerToken)
    .connection()
    .query.updateTable('supportMailServers')
    .set({ imapHost: 'imap.moved.test' })
    .where('id', '=', id)
    .execute();
  await servers.refresh();
  const providers = testApp.application.config.get<{ providers: Providers }>(
    'mail',
  )!.providers;
  expect(providers[key]?.imap?.host).toBe('imap.moved.test');
  await remove(admin, id);
});

test('the connect list names servers and leaves out what nobody configured', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const user = await send(admin, 'POST', '/supportMailboxes/serviceUsers', {
    name: `Mail ${randomUUID().slice(0, 6)}`,
  });
  const accounts = () =>
    send(
      admin,
      'GET',
      `/supportMailboxes/accounts?serviceUserId=${user.body.data.id}`,
    );
  const before = await accounts();
  expect(before.body.data.providers).toEqual([]);
  const created = await send(admin, 'POST', '/supportMailServers', {
    ...input,
    imapHost: 'imap.listed.test',
  });
  const after = await accounts();
  expect(
    after.body.data.providers.filter(
      (p: { type: string }) => p.type === 'imap-smtp',
    ),
  ).toMatchObject([
    {
      name: created.body.data.key,
      label: 'Example Mail',
      connection: 'credentials',
    },
  ]);
  await remove(admin, created.body.data.id);
});

test('connecting through a common service sets its server up once, and a second mailbox reuses it', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const mail = testApp.application.container.resolve(mailServiceToken);
  const connect = vi.spyOn(mail, 'connectAccount').mockImplementation(
    async (_context, input) =>
      ({
        id: randomUUID(),
        address: input.address,
        provider: input.provider,
      }) as never,
  );
  const user = await send(admin, 'POST', '/supportMailboxes/serviceUsers', {
    name: `Mail ${randomUUID().slice(0, 6)}`,
  });
  const server = { ...input, name: 'QQ Mail', imapHost: 'IMAP.Reuse.test' };
  const first = await send(admin, 'POST', '/supportMailboxes/connect', {
    serviceUserId: user.body.data.id,
    server,
    address: 'one@reuse.test',
    password: 'code',
  });
  expect(first.status).toBe(200);
  const second = await send(admin, 'POST', '/supportMailboxes/connect', {
    serviceUserId: user.body.data.id,
    server,
    address: 'two@reuse.test',
    password: 'code',
  });
  expect(second.status).toBe(200);
  const rows = (
    await send(admin, 'GET', '/supportMailServers')
  ).body.data.filter(
    (s: { imapHost: string }) => s.imapHost === 'imap.reuse.test',
  );
  expect(rows).toHaveLength(1);
  expect(connect.mock.calls.map(([, call]) => call.provider)).toEqual([
    { type: 'imap-smtp', name: rows[0].key },
    { type: 'imap-smtp', name: rows[0].key },
  ]);
  // Mail can resolve it at once.
  expect((await mail.listProviders()).some((p) => p.name === rows[0].key)).toBe(
    true,
  );

  const both = await send(admin, 'POST', '/supportMailboxes/connect', {
    serviceUserId: user.body.data.id,
    server,
    provider: { type: 'imap-smtp', name: rows[0].key },
    address: 'three@reuse.test',
    password: 'code',
  });
  expect(both.status).toBe(400);
  connect.mockRestore();
  await remove(admin, rows[0].id);
});

test('connecting again after an unsaved try continues under the same service account', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const mail = testApp.application.container.resolve(mailServiceToken);
  const address = `left${randomUUID().slice(0, 6)}@retry.test`;
  const first = await send(admin, 'POST', '/supportMailboxes/serviceUsers', {
    name: address,
    address,
  });
  expect(first.status).toBe(200);
  // The first try connected the account, and the mailbox was never saved.
  const managed = vi.spyOn(mail, 'listManagedAccounts').mockResolvedValue([
    {
      id: randomUUID(),
      userId: first.body.data.id,
      address: address.toUpperCase(),
      provider: { type: 'imap-smtp', name: 'imap-retry-test' },
    },
  ] as never);
  const again = await send(admin, 'POST', '/supportMailboxes/serviceUsers', {
    name: address,
    address,
  });
  expect(again.body.data).toEqual(first.body.data);

  // Under another user, Mail's bare refusal becomes a reason the page can show.
  const other = await send(admin, 'POST', '/supportMailboxes/serviceUsers', {
    name: `Other ${randomUUID().slice(0, 6)}`,
  });
  expect(other.body.data.id).not.toBe(first.body.data.id);
  const connect = vi.spyOn(mail, 'connectAccount');
  const taken = await send(admin, 'POST', '/supportMailboxes/connect', {
    serviceUserId: other.body.data.id,
    provider: { type: 'imap-smtp', name: 'imap-retry-test' },
    address,
    password: 'code',
  });
  expect(taken.status).toBe(400);
  expect(JSON.stringify(taken.body)).toContain('MAIL_ADDRESS_TAKEN');
  expect(connect).not.toHaveBeenCalled();
  connect.mockRestore();
  managed.mockRestore();
});

test('a sign-in at a mail provider returns to the new support mailbox page', ({
  testApp,
}) => {
  expect(testApp.application.config.get('mail.oauthReturnUrl')).toBe(
    '/settings/support-mailboxes/new',
  );
});

test('finds a known service from the domain alone', async ({ testApp }) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const found = await send(
    admin,
    'GET',
    '/supportMailboxes/detect?domain=gmail.com',
  );
  expect(found.status).toBe(200);
  expect(found.body.data).toMatchObject({
    kind: 'server',
    name: 'Gmail',
    server: { imapHost: 'imap.gmail.com', smtpPort: 465 },
  });
});
