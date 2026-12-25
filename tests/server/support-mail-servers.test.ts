import { promises as dns } from 'node:dns';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { mailServiceToken } from '@nocobase/app-plugin-mail/server';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { beforeEach, expect, vi } from 'vitest';
import { supportMailServersToken } from '../../server/providers/support-mail.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import { send } from '../helpers/support-mail-world.js';

const lookup = vi.hoisted(() => vi.fn());
vi.mock('node:dns/promises', async (original) => ({
  ...(await original<typeof import('node:dns/promises')>()),
  lookup,
}));

const incoming = '93.184.216.34';
const outgoing = '93.184.216.35';
beforeEach(() => {
  // Mail resolves through the `node:dns` object, this application through `node:dns/promises`: one answer for both.
  vi.spyOn(dns, 'lookup').mockImplementation(lookup as never);
  lookup
    .mockReset()
    .mockImplementation(async (host: string) => [
      { address: host.startsWith('imap') ? incoming : outgoing, family: 4 },
    ]);
});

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
    ['POST', '/supportMailboxes/connect'],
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
  // So does one saved on another node, which this one's configuration does not hold yet.
  const connection = testApp.application.container
    .resolve(databaseManagerToken)
    .connection();
  const row = await connection.query
    .selectFrom('supportMailServers')
    .selectAll()
    .where('id', '=', second.body.data.id as string)
    .executeTakeFirst();
  await connection.query
    .insertInto('supportMailServers')
    .values({ ...row, id: randomUUID(), key: 'imap-example-test-3' })
    .execute();
  const third = await send(admin, 'POST', '/supportMailServers', input);
  expect(third.status).toBe(200);
  expect(third.body.data.key).toBe('imap-example-test-4');
  await remove(admin, third.body.data.id);
  await connection.query
    .deleteFrom('supportMailServers')
    .where('key', '=', 'imap-example-test-3')
    .execute();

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

  // In use: its address stays, since Mail would sign in at the new one with the saved passwords; the rest may change.
  const managed = vi.spyOn(mail, 'listManagedAccounts');
  const now = {
    ...input,
    imapHost: 'imap2.example.test',
    sentCopyMode: 'server',
  };
  managed.mockResolvedValue([{ provider: { name: key } }] as never);
  for (const change of [
    { imapHost: 'elsewhere.example.test' },
    { imapPort: 1993 },
    { imapSecure: false },
    { smtpHost: 'elsewhere.example.test' },
    { smtpPort: 1465 },
    { smtpSecure: false },
  ]) {
    const moved = await send(admin, 'PUT', `/supportMailServers/${id}`, {
      ...now,
      ...change,
    });
    expect(moved.status).toBe(400);
    expect(JSON.stringify(moved.body)).toContain('MAIL_SERVER_IN_USE');
  }
  expect(providers()[key]?.imap?.host).toBe('imap2.example.test');
  const renamed = await send(admin, 'PUT', `/supportMailServers/${id}`, {
    ...now,
    name: 'Renamed Mail',
    sentCopyMode: 'client',
  });
  expect(renamed.status).toBe(200);
  expect(providers()[key]?.sentCopyMode).toBe('client');
  managed.mockReset();

  // In use: refused, and it keeps working.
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

test('rejects restricted addresses before writing any server, including inline setup', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const user = await send(admin, 'POST', '/supportMailboxes/serviceUsers', {
    name: 'Restricted',
  });
  const created = await send(admin, 'POST', '/supportMailServers', input);
  const id = created.body.data.id;
  const servers = () =>
    testApp.application.container.resolve(supportMailServersToken).list();
  const before = await servers();
  const blocked = { ...input, imapHost: '127.0.0.1', allowPrivateRelays: true };
  expect(
    (await send(admin, 'POST', '/supportMailServers', blocked)).status,
  ).toBe(400);
  expect(
    (
      await send(admin, 'PUT', `/supportMailServers/${id}`, {
        ...input,
        smtpHost: 'fd00::1',
        allowPrivateRelays: true,
      })
    ).status,
  ).toBe(400);
  lookup.mockResolvedValue([
    { address: incoming, family: 4 },
    { address: 'fe80::1', family: 6 },
  ]);
  const inline = await send(admin, 'POST', '/supportMailboxes/connect', {
    serviceUserId: user.body.data.id,
    server: { ...input, smtpHost: 'mixed.test' },
    address: 'test@mixed.test',
    password: randomUUID(),
  });
  expect(inline.status).toBe(400);
  expect(JSON.stringify(inline.body)).toContain('MAIL_SERVER_ADDRESS_BLOCKED');
  expect(await servers()).toEqual(before);
  await remove(admin, id);
});

test('a provider that is not set up, and an account Mail does not have, are said rather than a server error', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const user = await send(admin, 'POST', '/supportMailboxes/serviceUsers', {
    name: `Mail ${randomUUID().slice(0, 6)}`,
  });
  const serviceUserId = user.body.data.id;
  const authorized = await send(admin, 'POST', '/supportMailboxes/authorize', {
    serviceUserId,
    provider: { type: 'gmail', name: 'gmail' },
  });
  expect(authorized).toMatchObject({
    status: 400,
    body: { error: { reason: 'MAIL_PROVIDER_UNAVAILABLE' } },
  });
  const saved = await send(admin, 'POST', '/supportMailboxes', {
    serviceUserId,
    accountId: 'gone',
    identityId: 'gone',
    displayName: 'Support',
  });
  expect(saved).toMatchObject({
    status: 400,
    body: { error: { reason: 'MAIL_ACCOUNT_INVALID' } },
  });
});

// Mail checks the address as the socket resolves it, so a refused one is never dialed. The handshakes are stubbed only
// for the endpoint a case is not about, leaving Mail's own check, provider resolution and error mapping in the test.
test('refuses either effective endpoint as it is dialed and preserves public TLS names and diagnostics', async ({
  testApp,
  onTestFinished,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const user = await send(admin, 'POST', '/supportMailboxes/serviceUsers', {
    name: 'Target check',
  });
  const created = await send(admin, 'POST', '/supportMailServers', input);
  const { key } = created.body.data;
  const connect = () =>
    send(admin, 'POST', '/supportMailboxes/connect', {
      serviceUserId: user.body.data.id,
      provider: { type: 'imap-smtp', name: key },
      address: 'mailbox@example.test',
      password: randomUUID(),
    });
  const requireMail = createRequire(
    createRequire(import.meta.url).resolve(
      '@nocobase/app-plugin-mail/package.json',
    ),
  );
  const { ImapFlow } = await import(
    new URL(
      './dist/esm/imap-flow.js',
      pathToFileURL(requireMail.resolve('imapflow/package.json')),
    ).href
  );
  const { default: nodemailer } = await import(
    new URL(
      './dist/esm/nodemailer.js',
      pathToFileURL(requireMail.resolve('nodemailer/package.json')),
    ).href
  );
  const resolves = (host: string) =>
    lookup.mockImplementation(async (name: string) =>
      name === host
        ? [
            { address: incoming, family: 4 },
            { address: '169.254.169.254', family: 4 },
          ]
        : [{ address: outgoing, family: 4 }],
    );
  const refused = async () => {
    const result = await connect();
    expect(result.status).toBe(400);
    expect(JSON.stringify(result.body)).toContain(
      'MAIL_SERVER_ADDRESS_BLOCKED',
    );
    expect(JSON.stringify(result.body)).not.toMatch(
      /169\.254|ConnectionRefused|TlsFailed/,
    );
  };
  resolves(input.imapHost);
  await refused();
  lookup.mockRejectedValue(
    Object.assign(new Error('Unknown host'), { code: 'ENOTFOUND' }),
  );
  const unknown = await connect();
  expect(unknown.status).toBe(503);
  expect(JSON.stringify(unknown.body)).toContain('imapHostNotFound');

  const imap = vi
    .spyOn(ImapFlow.prototype, 'connect')
    .mockResolvedValue(undefined);
  const logout = vi
    .spyOn(ImapFlow.prototype, 'logout')
    .mockResolvedValue(undefined);
  onTestFinished(() => {
    imap.mockRestore();
    logout.mockRestore();
  });
  resolves(input.smtpHost);
  await refused();
  imap.mockClear();

  const verify = vi
    .fn()
    .mockRejectedValue(
      Object.assign(new Error('TLS failed'), { code: 'ETLS' }),
    );
  const smtp = vi
    .spyOn(nodemailer, 'createTransport')
    .mockReturnValue({ verify, close: vi.fn() });
  onTestFinished(() => smtp.mockRestore());

  lookup.mockImplementation(async (name: string) => [
    { address: name === input.imapHost ? incoming : outgoing, family: 4 },
  ]);
  const result = await connect();
  expect(imap.mock.contexts[0]).toMatchObject({
    host: input.imapHost,
    port: 993,
  });
  expect(smtp).toHaveBeenCalledWith(
    expect.objectContaining({
      host: input.smtpHost,
      port: 465,
    }),
  );
  expect(verify).toHaveBeenCalledOnce();
  expect(JSON.stringify(result.body)).toContain('smtpTlsFailed');

  // Let verification succeed, then deny any new sockets opened by the initial background sync.
  verify.mockImplementationOnce(async () => {
    lookup.mockResolvedValue([{ address: '127.0.0.1', family: 4 }]);
    return true;
  });
  const connected = await connect();
  expect(connected.status).toBe(200);
  expect(connected.body.data.provider).toMatchObject({
    type: 'imap-smtp',
    name: key,
  });
  await testApp.application.container
    .resolve(mailServiceToken)
    .removeAccount({ actorId: user.body.data.id }, connected.body.data.id);
});
