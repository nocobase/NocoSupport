import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken, type DatabaseManager } from '@nocobase/db';
import { describe, expect, vi } from 'vitest';

import { createSupportTestServer } from '../helpers/support-test-server.js';
import { defaultSupportApiLimits } from '../../server/config/support-api.js';
import { integrationRoutes } from '../../server/routes/support/integration.js';
import {
  apiAccessKeysChanged,
  FailedKeyGuard,
  hashApiKey,
  take,
} from '../../server/support/api-limits.js';
import { appendEntry } from '../../server/support/tickets.js';

const config = {
  // The example service catalog: tickets need a default service.
  app: { publicOrigin: 'http://localhost', sampleData: true },
  auth: { secret: 'test-auth-secret-at-least-32-characters' },
  users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
};

/**
 * The integration routes over the real rate windows, with Better Auth replaced by a stub that lets the
 * keys starting with `valid` pass and answers every other key 401, recording each key it was asked about.
 */
function stubIntegration(
  database: DatabaseManager,
  appName: string,
  address = '198.51.100.7',
  onAuthenticate?: () => void | Promise<void>,
) {
  const seen: string[] = [];
  const routes = integrationRoutes({
    database,
    runtime: () => {
      throw new Error('Not reached.');
    },
    appName,
    limits: () => ({ ...defaultSupportApiLimits, failedKeysPerMinute: 2 }),
    authenticate: async (c) => {
      const key = c.req.header('x-api-key') ?? '';
      seen.push(key);
      await onAuthenticate?.();
      return key.startsWith('valid')
        ? c.json({ authenticated: true })
        : c.json({ error: { reason: 'UNAUTHENTICATED' } }, 401);
    },
    files: () => {
      throw new Error('Not reached.');
    },
  });
  const call = (
    key: string,
    remoteAddress = address,
    headers: Record<string, string> = {},
  ) =>
    routes.request(
      '/integration/tickets',
      { headers: { ...headers, 'x-api-key': key } },
      { incoming: { socket: { remoteAddress } } },
    );
  const windows = () =>
    database
      .connection()
      .query.selectFrom('supportApiRateWindows')
      .select(['id', 'count'])
      .where('id', 'like', `%${address}%`)
      .orderBy('id')
      .execute();
  return { seen, call, windows };
}

/**
 * Gives an API access the key `key`, stored the way Better Auth stores it, so the stub's `valid` keys are
 * known. Nothing tells this process's guards, as when another process issues the key. Answers the key's id.
 */
async function holdKey(database: DatabaseManager, key: string) {
  const now = new Date();
  const keyId = randomUUID();
  await database
    .connection()
    .query.insertInto('apikey')
    .values({
      id: keyId,
      key: hashApiKey(key),
      referenceId: randomUUID(),
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  await database
    .connection()
    .query.insertInto('supportApiClients')
    .values({
      id: randomUUID(),
      name: `Held ${key}`,
      companyId: randomUUID(),
      serviceUserId: randomUUID(),
      keyId,
      createdById: randomUUID(),
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  return keyId;
}

const test = createAppTest({ createServer: createSupportTestServer, config });

type TestApp = Parameters<typeof signIn>[0];
type Session = Awaited<ReturnType<typeof signIn>>;
type Body = Record<string, any>;
type Request = (path: string, init?: RequestInit) => Promise<Response>;

const operationKey = () => `${Date.now()}.${randomUUID()}`;

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
  key = operationKey(),
): Promise<{ status: number; body: Body }> {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': key,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : undefined) as Body,
  };
}

async function person(
  testApp: TestApp,
  admin: Session,
  username: string,
  sets: string[],
): Promise<Session> {
  const credentials = {
    name: username,
    username,
    email: `${username}@example.test`,
    password: 'Support-test-123!',
  };
  const created = await send(admin, 'POST', '/users', {
    ...credentials,
    roleScopes: { app: sets },
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { username, password: credentials.password });
}

let worlds = 0;

async function world(testApp: TestApp, request: Request) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `apilead${n}`, [
    'support-supervisor',
  ]);
  const agent = await person(testApp, admin, `apiagent${n}`, ['support-agent']);
  const companyOf = async (name: string) =>
    (
      await send(lead, 'POST', '/companies', {
        name,
        ownerId: lead.user.id,
      })
    ).body.data as Body;
  const contactOf = async (companyId: string, name: string, email: string) =>
    (await send(lead, 'POST', '/contacts', { name, companyId, email })).body
      .data as Body;
  const company = await companyOf(`接入客户${n}`);
  const other = await companyOf(`别家${n}`);
  const alice = await contactOf(
    company.id,
    `Alice${n}`,
    `alice${n}@customer.test`,
  );
  const carol = await contactOf(other.id, `Carol${n}`, `carol${n}@other.test`);
  return {
    admin,
    lead,
    agent,
    company,
    other,
    alice,
    carol,
    ...integrationRequests(lead, request),
  };
}

function integrationRequests(manager: Session, request: Request) {
  const issue = async (companyId: string, name = 'ERP') => {
    const created = await send(manager, 'POST', '/supportApiClients', {
      name,
      companyId,
    });
    expect(created.status).toBe(201);
    return created.body.data as { client: Body; secret: string };
  };
  /** A request the way an external system makes it: only the key, no session. */
  const call = async (
    secret: string,
    method: string,
    path: string,
    body?: unknown,
    key = operationKey(),
  ) => {
    const response = await request(path, {
      method,
      headers: {
        'x-api-key': secret,
        'content-type': 'application/json',
        'Idempotency-Key': key,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return {
      status: response.status,
      headers: response.headers,
      body: (text ? JSON.parse(text) : undefined) as Body,
    };
  };
  return { issue, call };
}

test('declares every route; only who may manage access sees it, and a key is shown once', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  expect((await request('/integration/tickets')).status).toBe(401);
  expect((await request('/supportApiClients')).status).toBe(401);
  const w = await world(testApp, request);

  // Agents hold no part of it, whatever they may do with tickets.
  expect((await send(w.agent, 'GET', '/supportApiClients')).status).toBe(403);
  expect(
    (
      await send(w.agent, 'POST', '/supportApiClients', {
        name: 'x',
        companyId: w.company.id,
      })
    ).status,
  ).toBe(403);

  const key = operationKey();
  const created = await send(
    w.lead,
    'POST',
    '/supportApiClients',
    { name: 'ERP', companyId: w.company.id },
    key,
  );
  expect(created.status).toBe(201);
  const { client, secret } = created.body.data as {
    client: Body;
    secret: string;
  };
  expect(secret.length).toBeGreaterThan(20);
  expect(client).toMatchObject({
    name: 'ERP',
    company: { id: w.company.id },
    revokedAt: null,
  });

  const account = await connection.query
    .selectFrom('supportApiClients')
    .select('serviceUserId')
    .where('id', '=', client.id)
    .executeTakeFirstOrThrow();
  const refused = await send(
    w.admin,
    'DELETE',
    `/users/${account.serviceUserId}?confirm=true`,
  );
  // User management knows people only, so an integration's account is not there to delete.
  expect(refused.status).toBe(404);
  expect(refused.body.error.reason).toBe('USER_NOT_FOUND');

  // Repeating the request finds the access and has no secret to answer; the list never shows one.
  const replay = await send(
    w.lead,
    'POST',
    '/supportApiClients',
    { name: 'ERP', companyId: w.company.id },
    key,
  );
  expect(replay.status).toBe(201);
  expect(replay.body.data.client.id).toBe(client.id);
  expect(replay.body.data.secret).toBeNull();
  const listed = await send(w.lead, 'GET', '/supportApiClients');
  const row = (listed.body.data as Body[]).find(({ id }) => id === client.id)!;
  expect(JSON.stringify(row)).not.toContain(secret);
  expect(secret.startsWith(row.keyStart as string)).toBe(true);

  const inactive = await send(w.lead, 'POST', '/supportApiClients', {
    name: 'x',
    companyId: 'missing',
  });
  expect(inactive.status).toBe(400);
  expect(inactive.body.error.reason).toBe('API_CLIENT_COMPANY_INVALID');
});

test('a key reaches its company’s API tickets and nothing else', async ({
  testApp,
  request,
}) => {
  const w = await world(testApp, request);
  const { secret } = await w.issue(w.company.id);
  const theirs = await w.issue(w.other.id, 'Other');

  // Nothing of the staff's, no management of keys, no account.
  for (const path of ['/tickets', '/companies', '/supportApiClients'])
    expect({
      path,
      status: (await w.call(secret, 'GET', path)).status,
    }).toEqual({ path, status: 403 });
  expect(
    (await w.call(secret, 'POST', '/auth/api-key/create', { name: 'another' }))
      .status,
  ).toBeGreaterThanOrEqual(400);
  expect(
    (await w.call('not-a-key', 'GET', '/integration/tickets')).body.error
      .reason,
  ).toBe('INVALID_API_KEY');
  // A person is not API access, an administrator included.
  const person = await send(w.admin, 'GET', '/integration/tickets');
  expect(person.status).toBe(403);
  expect(person.body.error.reason).toBe('API_ACCESS_DENIED');

  const created = await w.call(secret, 'POST', '/integration/tickets', {
    title: '打印机坏了',
    description: '三楼的打印机不出纸。',
    contactEmail: w.alice.email.toUpperCase(),
    impact: 'team',
  });
  expect(created.status).toBe(201);
  const ticket = created.body.data as Body;
  expect(ticket).toMatchObject({
    title: '打印机坏了',
    status: 'inProgress',
    contact: { id: w.alice.id, email: w.alice.email },
    canReply: true,
    externalId: null,
  });
  // Staff see it as any other ticket, from this channel.
  const staffView = await send(w.lead, 'GET', `/tickets/${ticket.id}`);
  expect(staffView.status).toBe(200);
  expect(staffView.body.data).toMatchObject({
    source: 'api',
    impact: 'team',
    company: { id: w.company.id },
  });

  // Another company's key cannot tell it exists, and cannot name another company's contact.
  expect(
    (await w.call(theirs.secret, 'GET', `/integration/tickets/${ticket.id}`))
      .status,
  ).toBe(404);
  expect(
    (
      await w.call(
        theirs.secret,
        'POST',
        `/integration/tickets/${ticket.id}/messages`,
        { content: 'x' },
      )
    ).status,
  ).toBe(404);
  const foreign = await w.call(secret, 'POST', '/integration/tickets', {
    title: 'x',
    description: 'x',
    contactId: w.carol.id,
  });
  expect(foreign.status).toBe(400);
  expect(foreign.body.error.reason).toBe('CONTACT_NOT_FOUND');
  expect(
    (
      await w.call(secret, 'POST', '/integration/tickets', {
        title: 'x',
        description: 'x',
      })
    ).status,
  ).toBe(400);

  // A ticket staff entered by hand for the company stays internal.
  const manual = await send(w.lead, 'POST', '/tickets', {
    title: '内部',
    companyId: w.company.id,
    contactId: w.alice.id,
    priority: 'normal',
  });
  expect(manual.status).toBe(201);
  expect(
    (await w.call(secret, 'GET', `/integration/tickets/${manual.body.data.id}`))
      .status,
  ).toBe(404);
  const list = await w.call(secret, 'GET', '/integration/tickets');
  expect((list.body.data as Body[]).map(({ id }) => id)).toEqual([ticket.id]);
});

test('an external reference and an operation key each keep a ticket from being made twice', async ({
  testApp,
  request,
  connection,
}) => {
  const w = await world(testApp, request);
  const { secret } = await w.issue(w.company.id);
  const theirs = await w.issue(w.other.id, 'Other');
  const input = {
    title: '重复',
    description: '只该有一张。',
    contactId: w.alice.id,
    externalId: 'ERP-1',
  };
  const key = operationKey();
  const first = await w.call(
    secret,
    'POST',
    '/integration/tickets',
    input,
    key,
  );
  expect(first.status).toBe(201);
  expect(first.body.data.externalId).toBe('ERP-1');

  const replay = await w.call(
    secret,
    'POST',
    '/integration/tickets',
    input,
    key,
  );
  expect(replay.status).toBe(201);
  expect(replay.body.data.id).toBe(first.body.data.id);

  const again = await w.call(secret, 'POST', '/integration/tickets', input);
  expect(again.status).toBe(409);
  expect(again.body.error.reason).toBe('EXTERNAL_ID_TAKEN');
  expect(again.body.error.metadata.ticketId).toBe(first.body.data.id);

  // Tickets without a reference are not held to it, and the database stops what the check might race past.
  const plain = await w.call(secret, 'POST', '/integration/tickets', {
    ...input,
    externalId: undefined,
  });
  expect(plain.status).toBe(201);
  await expect(
    connection.query
      .updateTable('tickets')
      .set({ externalId: 'ERP-1' })
      .where('id', '=', plain.body.data.id as string)
      .execute(),
  ).rejects.toThrow();

  // The same reference is free at another company.
  const elsewhere = await w.call(
    theirs.secret,
    'POST',
    '/integration/tickets',
    {
      ...input,
      contactId: w.carol.id,
    },
  );
  expect(elsewhere.status).toBe(201);

  const found = await w.call(
    secret,
    'GET',
    '/integration/tickets?externalId=ERP-1',
  );
  expect((found.body.data as Body[]).map(({ id }) => id)).toEqual([
    first.body.data.id,
  ]);
  const staffView = await send(
    w.lead,
    'GET',
    `/tickets/${first.body.data.id as string}`,
  );
  expect(staffView.body.data.externalId).toBe('ERP-1');
});

test('the conversation goes both ways, resumes and reopens, and nothing internal leaves', async ({
  app,
  testApp,
  request,
}) => {
  const w = await world(testApp, request);
  const { secret } = await w.issue(w.company.id);
  const ticket = (
    await w.call(secret, 'POST', '/integration/tickets', {
      title: '对话',
      description: '开始。',
      contactId: w.alice.id,
    })
  ).body.data as Body;
  const path = `/integration/tickets/${ticket.id as string}`;

  // A reply and a note: the system sees the reply alone, and waiting for the customer reads that way.
  const replied = await send(w.lead, 'POST', `/tickets/${ticket.id}/entries`, {
    type: 'reply',
    content: '请确认型号。',
    then: { transition: 'pause' },
  });
  expect(replied.status).toBe(201);
  await send(w.lead, 'POST', `/tickets/${ticket.id}/entries`, {
    type: 'note',
    content: '内部备注',
  });
  const read = await w.call(secret, 'GET', `${path}/messages`);
  expect(read.status).toBe(200);
  expect(read.body.data).toHaveLength(1);
  const reply = (read.body.data as Body[])[0];
  expect(reply).toMatchObject({
    kind: 'support',
    byAgent: false,
    content: '请确认型号。',
    attachments: [],
  });
  expect(JSON.stringify(read.body)).not.toContain('内部备注');
  expect((await w.call(secret, 'GET', path)).body.data.status).toBe(
    'waitingForYou',
  );

  // The customer answers: the entry is theirs, by the contact's name, and the ticket moves again.
  const answer = await w.call(secret, 'POST', `${path}/messages`, {
    content: '型号是 X100。',
  });
  expect(answer.status).toBe(201);
  expect(answer.body.data.message).toMatchObject({
    kind: 'customer',
    author: { name: w.alice.name },
    content: '型号是 X100。',
  });
  expect(answer.body.data.ticket.status).toBe('inProgress');

  // Only what is new, from the last id seen.
  const fresh = await w.call(
    secret,
    'GET',
    `${path}/messages?afterId=${reply.id as string}`,
  );
  expect((fresh.body.data as Body[]).map(({ content }) => content)).toEqual([
    '型号是 X100。',
  ]);

  // Finished: a message reopens it within the period.
  const state = (await send(w.lead, 'GET', `/tickets/${ticket.id}`)).body.data;
  const done = await send(
    w.lead,
    'POST',
    `/lifecycles/tickets/${ticket.id}/fire`,
    {
      transition: 'complete',
      requestId: randomUUID(),
      expectVersion: state.version,
    },
  );
  expect(done.status).toBe(200);
  const finished = (await w.call(secret, 'GET', path)).body.data as Body;
  expect(finished).toMatchObject({
    status: 'resolved',
    canReply: true,
    reopensOnReply: true,
  });
  const reopened = await w.call(secret, 'POST', `${path}/messages`, {
    content: '还是不行。',
  });
  expect(reopened.status).toBe(201);
  expect(reopened.body.data.ticket.status).toBe('inProgress');

  // A reply an agent sent says so, with no person's name on it.
  await appendEntry(app.container.resolve(databaseManagerToken).connection(), {
    ticketId: ticket.id as string,
    at: new Date(),
    type: 'reply',
    actorType: 'agent',
    actorId: null,
    content: '请重启设备。',
    customerVisible: true,
  });
  const latest = (await w.call(secret, 'GET', `${path}/messages`)).body
    .data as Body[];
  expect(latest.at(-1)).toMatchObject({
    kind: 'support',
    byAgent: true,
    author: { name: '' },
  });

  // An empty message says nothing.
  expect(
    (await w.call(secret, 'POST', `${path}/messages`, { content: '  ' }))
      .status,
  ).toBe(400);
});

test('a list pages by token and polls by the last change', async ({
  testApp,
  request,
}) => {
  const w = await world(testApp, request);
  const { secret } = await w.issue(w.company.id);
  const ids: string[] = [];
  for (const title of ['一', '二', '三']) {
    const created = await w.call(secret, 'POST', '/integration/tickets', {
      title,
      description: title,
      contactId: w.alice.id,
    });
    ids.push(created.body.data.id as string);
  }
  const first = await w.call(secret, 'GET', '/integration/tickets?pageSize=2');
  expect(first.body.data).toHaveLength(2);
  const token = first.body.meta.nextPageToken as string;
  expect(token).toBeTruthy();
  const second = await w.call(
    secret,
    'GET',
    `/integration/tickets?pageSize=2&pageToken=${token}`,
  );
  expect(second.body.data).toHaveLength(1);
  expect(second.body.meta.nextPageToken).toBeUndefined();
  expect(
    [...(first.body.data as Body[]), ...(second.body.data as Body[])]
      .map(({ id }) => id as string)
      .sort(),
  ).toEqual([...ids].sort());
  expect(
    (await w.call(secret, 'GET', '/integration/tickets?pageToken=bad')).status,
  ).toBe(400);

  // A support reply moves the ticket past the time last seen.
  const seen = (second.body.data as Body[])[0].updatedAt as string;
  const quiet = await w.call(
    secret,
    'GET',
    `/integration/tickets?updatedAfter=${encodeURIComponent(seen)}`,
  );
  expect(quiet.body.data).toEqual([]);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await send(w.lead, 'POST', `/tickets/${ids[0]}/entries`, {
    type: 'reply',
    content: '收到。',
  });
  const moved = await w.call(
    secret,
    'GET',
    `/integration/tickets?updatedAfter=${encodeURIComponent(seen)}`,
  );
  expect((moved.body.data as Body[]).map(({ id }) => id)).toEqual([ids[0]]);
});

test('regenerating stops the old key, revoking stops it for good, and an inactive company stops all', async ({
  testApp,
  request,
}) => {
  const w = await world(testApp, request);
  const { client, secret } = await w.issue(w.company.id);
  expect((await w.call(secret, 'GET', '/integration/tickets')).status).toBe(
    200,
  );
  const made = (
    await w.call(secret, 'POST', '/integration/tickets', {
      title: '撤销前建的',
      description: '留给客服的工单。',
      contactId: w.alice.id,
    })
  ).body.data as Body;
  // Access that stands is not deleted: it is revoked first.
  const standing = await send(
    w.lead,
    'DELETE',
    `/supportApiClients/${client.id as string}/record`,
  );
  expect(standing.status).toBe(400);
  expect(standing.body.error.reason).toBe('API_CLIENT_NOT_REVOKED');
  const used = await send(w.lead, 'GET', '/supportApiClients');
  expect(
    (used.body.data as Body[]).find(({ id }) => id === client.id)!.lastUsedAt,
  ).toBeTruthy();

  const rotated = await send(
    w.lead,
    'POST',
    `/supportApiClients/${client.id as string}/rotate`,
  );
  expect(rotated.status).toBe(200);
  const fresh = rotated.body.data.secret as string;
  expect(fresh).not.toBe(secret);
  expect((await w.call(secret, 'GET', '/integration/tickets')).status).toBe(
    401,
  );
  expect((await w.call(fresh, 'GET', '/integration/tickets')).status).toBe(200);

  // A suspended company's key answers, but reaches nothing.
  const suspended = await send(w.lead, 'PATCH', `/companies/${w.company.id}`, {
    version: (await send(w.lead, 'GET', `/companies/${w.company.id}`)).body.data
      .version,
    status: 'inactive',
  });
  expect(suspended.status).toBe(200);
  const refused = await w.call(fresh, 'GET', '/integration/tickets');
  expect(refused.status).toBe(403);
  expect(refused.body.error.reason).toBe('API_ACCESS_DENIED');

  const revoked = await send(
    w.lead,
    'DELETE',
    `/supportApiClients/${client.id as string}`,
  );
  expect(revoked.status).toBe(204);
  expect((await w.call(fresh, 'GET', '/integration/tickets')).status).toBe(401);
  expect(
    (await send(w.lead, 'DELETE', `/supportApiClients/${client.id as string}`))
      .status,
  ).toBe(204);
  const again = await send(
    w.lead,
    'POST',
    `/supportApiClients/${client.id as string}/rotate`,
  );
  expect(again.status).toBe(400);
  expect(again.body.error.reason).toBe('API_CLIENT_REVOKED');
  const row = (
    (await send(w.lead, 'GET', '/supportApiClients')).body.data as Body[]
  ).find(({ id }) => id === client.id)!;
  expect(row.revokedAt).toBeTruthy();
  expect(row.keyStart).toBeNull();

  // Revoked, its record can be deleted, by who manages access only; its ticket stays, no longer naming it.
  expect(
    (await send(w.lead, 'GET', `/tickets/${made.id as string}`)).body.data
      .apiClientName,
  ).toBe('ERP');
  expect(
    (
      await send(
        w.agent,
        'DELETE',
        `/supportApiClients/${client.id as string}/record`,
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await send(
        w.lead,
        'DELETE',
        `/supportApiClients/${client.id as string}/record`,
      )
    ).status,
  ).toBe(204);
  expect(
    (
      (await send(w.lead, 'GET', '/supportApiClients')).body.data as Body[]
    ).some(({ id }) => id === client.id),
  ).toBe(false);
  const kept = (await send(w.lead, 'GET', `/tickets/${made.id as string}`)).body
    .data as Body;
  expect(kept).toMatchObject({ source: 'api', apiClientName: null });
  expect(
    (
      await send(
        w.lead,
        'DELETE',
        `/supportApiClients/${client.id as string}/record`,
      )
    ).status,
  ).toBe(404);

  // Access that stands holds a company back; revoked, it no longer does, and goes with it.
  const bare = (
    await send(w.lead, 'POST', '/companies', {
      name: `无人公司${Date.now()}`,
      ownerId: w.lead.user.id,
    })
  ).body.data as Body;
  const access = await w.issue(bare.id as string, 'Bare');
  const inUse = await send(w.lead, 'DELETE', `/companies/${bare.id as string}`);
  expect(inUse.status).toBe(400);
  expect(inUse.body.error.reason).toBe('COMPANY_IN_USE');
  await send(
    w.lead,
    'DELETE',
    `/supportApiClients/${access.client.id as string}`,
  );
  expect(
    (await send(w.lead, 'DELETE', `/companies/${bare.id as string}`)).status,
  ).toBe(204);
});

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44,
  0x52,
]);

test('files go both ways with the key, and only those of its own conversation', async ({
  testApp,
  request,
}) => {
  const w = await world(testApp, request);
  const { secret } = await w.issue(w.company.id);
  const theirs = await w.issue(w.other.id, 'Other');

  /** An upload the way an external system makes it: multipart, only the key. */
  const upload = async (
    key: string | null,
    name: string,
    content: Uint8Array | string = PNG,
    type = 'image/png',
  ) => {
    const form = new FormData();
    form.append('file', new File([content], name, { type }));
    const response = await request('/integration/files', {
      method: 'POST',
      headers: key ? { 'x-api-key': key } : {},
      body: form,
    });
    return { status: response.status, body: (await response.json()) as Body };
  };
  const download = async (key: string, fileId: string) => {
    const response = await request(`/integration/files/${fileId}`, {
      headers: { 'x-api-key': key },
    });
    return {
      status: response.status,
      headers: response.headers,
      bytes: new Uint8Array(await response.arrayBuffer()),
    };
  };

  // Uploading needs the key, a file, and one the attachment settings accept.
  expect((await upload(null, 'shot.png')).status).toBe(401);
  const program = await upload(
    secret,
    'tool.bin',
    new Uint8Array([0x4d, 0x5a, 0x90, 0x00]),
    'application/octet-stream',
  );
  expect(program.status).toBe(400);
  expect(program.body.error.reason).toBe('FILE_TYPE_BLOCKED');
  const nothing = await request('/integration/files', {
    method: 'POST',
    headers: { 'x-api-key': secret },
    body: new FormData(),
  });
  expect(nothing.status).toBe(400);
  expect(((await nothing.json()) as Body).error.reason).toBe('FILE_REQUIRED');

  // A ticket is created with its files, and answers where each is read.
  const shot = await upload(secret, '截图.png');
  expect(shot.status).toBe(201);
  expect(shot.body.data).toMatchObject({
    filename: '截图.png',
    mimeType: 'image/png',
    size: PNG.length,
  });
  // The type kept is the server's, from the extension, never what the caller claimed.
  const storedType = async (fileId: string) =>
    (
      await testApp.application.container
        .resolve(databaseManagerToken)
        .connection()
        .query.selectFrom('supportFiles')
        .select('mimeType')
        .where('id', '=', fileId)
        .executeTakeFirstOrThrow()
    ).mimeType;
  for (const [name, expected] of [
    ['notes.txt', 'text/plain'],
    ['page.rtf', 'application/octet-stream'],
    ['page.html', 'application/octet-stream'],
  ] as const) {
    const claimed = await upload(
      secret,
      name,
      '<script>1</script>',
      'text/html',
    );
    expect(claimed.status).toBe(201);
    expect(claimed.body.data.mimeType).toBe(expected);
    expect(await storedType(claimed.body.data.id as string)).toBe(expected);
  }
  const created = await w.call(secret, 'POST', '/integration/tickets', {
    title: '带附件',
    description: '见截图。',
    contactId: w.alice.id,
    fileIds: [shot.body.data.id],
  });
  expect(created.status).toBe(201);
  const ticket = created.body.data as Body;
  expect(ticket.attachments).toHaveLength(1);
  expect(ticket.attachments[0]).toMatchObject({
    id: shot.body.data.id,
    filename: '截图.png',
  });
  expect(ticket.attachments[0].url).toMatch(
    new RegExp(`/api/integration/files/${shot.body.data.id as string}$`),
  );
  const path = `/integration/tickets/${ticket.id as string}`;
  const read = await download(secret, shot.body.data.id as string);
  expect(read.status).toBe(200);
  expect([...read.bytes]).toEqual([...PNG]);
  expect(read.headers.get('content-disposition')).toContain('attachment');
  expect(read.headers.get('x-content-type-options')).toBe('nosniff');

  // A file is sent once: the same upload cannot go with a second message.
  const again = await w.call(secret, 'POST', `${path}/messages`, {
    content: '再发一次',
    fileIds: [shot.body.data.id],
  });
  expect(again.status).toBe(400);
  expect(again.body.error.reason).toBe('FILE_NOT_ATTACHABLE');

  // A message may be files alone, and the people handling the ticket see them under it.
  const log = await upload(
    secret,
    'export.log',
    'timeout after 30s',
    'text/plain',
  );
  const sent = await w.call(secret, 'POST', `${path}/messages`, {
    fileIds: [log.body.data.id],
  });
  expect(sent.status).toBe(201);
  expect(sent.body.data.message).toMatchObject({
    kind: 'customer',
    content: '',
    attachments: [{ id: log.body.data.id, filename: 'export.log' }],
  });
  expect((await w.call(secret, 'POST', `${path}/messages`, {})).status).toBe(
    400,
  );
  const staffView = await send(w.lead, 'GET', `/tickets/${ticket.id}/entries`);
  expect(JSON.stringify(staffView.body)).toContain('export.log');

  // Another company's key attaches none of this one's uploads and reads none of its files.
  const mine = await upload(secret, 'mine.png');
  const theirTicket = await w.call(
    theirs.secret,
    'POST',
    '/integration/tickets',
    {
      title: '别家',
      description: '别家的工单。',
      contactId: w.carol.id,
      fileIds: [mine.body.data.id],
    },
  );
  expect(theirTicket.status).toBe(400);
  expect(theirTicket.body.error.reason).toBe('FILE_NOT_ATTACHABLE');
  expect(
    (await download(theirs.secret, shot.body.data.id as string)).status,
  ).toBe(404);
  expect(
    (await download(theirs.secret, mine.body.data.id as string)).status,
  ).toBe(404);
  // Its own upload is readable while it waits.
  expect((await download(secret, mine.body.data.id as string)).status).toBe(
    200,
  );

  // Support's reply brings its file out; an internal note's never leaves.
  const staffUpload = async (name: string) => {
    const form = new FormData();
    form.append('file', new File([PNG], name, { type: 'image/png' }));
    const response = await w.lead.fetch('/supportFiles/uploadOne', {
      method: 'POST',
      headers: { origin: 'http://localhost' },
      body: form,
    });
    return ((await response.json()) as Body).data.record as Body;
  };
  const forCustomer = await staffUpload('steps.png');
  const internal = await staffUpload('internal.png');
  expect(
    (
      await send(w.lead, 'POST', `/tickets/${ticket.id}/entries`, {
        type: 'reply',
        content: '步骤见图。',
        fileIds: [forCustomer.id],
      })
    ).status,
  ).toBe(201);
  expect(
    (
      await send(w.lead, 'POST', `/tickets/${ticket.id}/entries`, {
        type: 'note',
        content: '内部图',
        fileIds: [internal.id],
      })
    ).status,
  ).toBe(201);
  const conversation = (await w.call(secret, 'GET', `${path}/messages`)).body
    .data as Body[];
  const reply = conversation.at(-1)!;
  expect(reply).toMatchObject({
    kind: 'support',
    attachments: [{ id: forCustomer.id, filename: 'steps.png' }],
  });
  expect(JSON.stringify(conversation)).not.toContain('internal.png');
  expect((await download(secret, forCustomer.id as string)).status).toBe(200);
  expect((await download(secret, internal.id as string)).status).toBe(404);
  expect((await download(secret, 'no-such-file')).status).toBe(404);

  // A ticket that did not come through the API keeps its files to itself.
  const staffTicket = (
    await send(w.lead, 'POST', '/tickets', {
      title: '客服建的',
      description: '带图',
      companyId: w.company.id,
      contactId: w.alice.id,
      fileIds: [(await staffUpload('staff.png')).id],
    })
  ).body.data as Body;
  expect(staffTicket?.id).toBeTruthy();
  const staffFiles = (await send(w.lead, 'GET', `/tickets/${staffTicket.id}`))
    .body.data as Body;
  expect(staffFiles.apiClientName).toBeNull();
  const staffFileId = (staffFiles.files?.[0]?.id ??
    staffFiles.descriptionFiles?.[0]?.id) as string | undefined;
  expect(staffFileId).toBeTruthy();
  expect((await download(secret, staffFileId!)).status).toBe(404);
});

test('an unknown address with a name makes the contact, and what is refused is kept for whoever manages the access', async ({
  testApp,
  request,
}) => {
  const w = await world(testApp, request);
  const { secret, client } = await w.issue(w.company.id);
  const access = async () =>
    (
      (await send(w.lead, 'GET', '/supportApiClients')).body.data as Body[]
    ).find((row) => row.id === client.id)!;
  expect((await access()).lastRefusal).toBeNull();

  // An address nobody has, with no name to make a contact by: refused, and the refusal is kept without what was sent.
  const unknown = await w.call(secret, 'POST', '/integration/tickets', {
    title: '机密标题',
    description: '机密内容',
    contactEmail: 'new.person@customer.test',
  });
  expect(unknown.status).toBe(400);
  expect(unknown.body.error.reason).toBe('CONTACT_NOT_FOUND');
  const refused = (await access()).lastRefusal as Body;
  expect(refused).toMatchObject({
    operation: 'createTicket',
    status: 400,
    reason: 'CONTACT_NOT_FOUND',
    field: 'contactEmail',
  });
  expect(JSON.stringify(refused)).not.toContain('机密');

  // With a name the contact is made in the key's company, without portal access, and the ticket is theirs.
  const created = await w.call(secret, 'POST', '/integration/tickets', {
    title: '新人的问题',
    description: '第一次报。',
    contactEmail: 'New.Person@customer.test',
    contactName: '新来的',
  });
  expect(created.status).toBe(201);
  expect(created.body.data.contact).toMatchObject({
    name: '新来的',
    email: 'new.person@customer.test',
  });
  const contact = (
    await send(
      w.lead,
      'GET',
      `/contacts/${created.body.data.contact.id as string}`,
    )
  ).body.data as Body;
  expect(contact).toMatchObject({
    companyId: w.company.id,
    employed: true,
    portalAccess: false,
  });
  // The same address again finds the same person, whatever name comes with it.
  const second = await w.call(secret, 'POST', '/integration/tickets', {
    title: '又一个问题',
    description: '第二次报。',
    contactEmail: 'new.person@customer.test',
    contactName: '别的名字',
  });
  expect(second.body.data.contact).toMatchObject({
    id: created.body.data.contact.id,
    name: '新来的',
  });

  // Two requests at once for someone new make one contact, and both tickets.
  const together = await Promise.all(
    ['甲', '乙'].map((title) =>
      w.call(secret, 'POST', '/integration/tickets', {
        title,
        description: '同时报。',
        contactEmail: 'same.time@customer.test',
        contactName: '同一个人',
      }),
    ),
  );
  expect(together.map((answer) => answer.status)).toEqual([201, 201]);
  expect(
    new Set(together.map((answer) => answer.body.data.contact.id as string))
      .size,
  ).toBe(1);

  // A name goes with an address, never with an id; and someone who left is neither written for nor made again.
  expect(
    (
      await w.call(secret, 'POST', '/integration/tickets', {
        title: 't',
        description: 'd',
        contactId: w.alice.id,
        contactName: 'x',
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await send(w.lead, 'PATCH', `/contacts/${w.alice.id as string}`, {
        version: w.alice.version,
        employed: false,
      })
    ).status,
  ).toBeLessThan(300);
  const left = await w.call(secret, 'POST', '/integration/tickets', {
    title: '离职的人',
    description: 'd',
    contactEmail: w.alice.email,
    contactName: 'Alice again',
  });
  expect(left.status).toBe(400);
  expect(left.body.error.reason).toBe('CONTACT_NOT_EMPLOYED');
  expect((await access()).lastRefusal).toMatchObject({
    reason: 'CONTACT_NOT_EMPLOYED',
  });

  // Looking for a ticket that is not there is not a refusal worth showing; a write that fails is.
  await w.call(secret, 'GET', '/integration/tickets/no-such-ticket');
  expect((await access()).lastRefusal).toMatchObject({
    reason: 'CONTACT_NOT_EMPLOYED',
  });
  const blank = await w.call(
    secret,
    'POST',
    `/integration/tickets/${created.body.data.id as string}/messages`,
    {},
  );
  expect(blank.status).toBe(400);
  expect((await access()).lastRefusal).toMatchObject({
    operation: 'createMessage',
    reason: 'INVALID_INPUT',
  });
});

test('past the reopen period a finished ticket takes no more messages', async ({
  app,
  testApp,
  request,
}) => {
  const w = await world(testApp, request);
  const { secret, client } = await w.issue(w.company.id);
  const ticket = (
    await w.call(secret, 'POST', '/integration/tickets', {
      title: '已经结束',
      description: '很久以前的问题。',
      contactId: w.alice.id,
    })
  ).body.data as Body;
  const path = `/integration/tickets/${ticket.id as string}`;
  const state = (await send(w.lead, 'GET', `/tickets/${ticket.id}`)).body.data;
  // The people handling it are told which of the company's systems it came from.
  expect(state.apiClientName).toBe('ERP');
  expect(
    (
      await send(w.lead, 'POST', `/lifecycles/tickets/${ticket.id}/fire`, {
        transition: 'complete',
        requestId: randomUUID(),
        expectVersion: state.version,
      })
    ).status,
  ).toBe(200);
  // Finished a moment ago: the customer may still write, and writing reopens it.
  expect((await w.call(secret, 'GET', path)).body.data).toMatchObject({
    status: 'resolved',
    canReply: true,
    reopensOnReply: true,
  });

  // Finished eight days ago, past the seven of the reopen period.
  await app.container
    .resolve(databaseManagerToken)
    .connection()
    .query.updateTable('tickets')
    .set({ completedAt: new Date(Date.now() - 8 * 24 * 3600_000) })
    .where('id', '=', ticket.id as string)
    .execute();
  expect((await w.call(secret, 'GET', path)).body.data).toMatchObject({
    status: 'resolved',
    canReply: false,
    reopensOnReply: false,
  });
  const late = await w.call(secret, 'POST', `${path}/messages`, {
    content: '过了八天，问题还在。',
  });
  expect(late.status).toBe(409);
  expect(late.body.error.reason).toBe('STATE_CHANGED');
  // Nothing was written, the ticket stays finished, and the refusal is there for whoever manages the access.
  expect((await w.call(secret, 'GET', `${path}/messages`)).body.data).toEqual(
    [],
  );
  expect((await w.call(secret, 'GET', path)).body.data.status).toBe('resolved');
  const access = (
    (await send(w.lead, 'GET', '/supportApiClients')).body.data as Body[]
  ).find((row) => row.id === client.id)!;
  expect(access.lastRefusal).toMatchObject({
    operation: 'createMessage',
    status: 409,
    reason: 'STATE_CHANGED',
  });
});

const limited = createAppTest({
  createServer: createSupportTestServer,
  config: {
    ...config,
    supportApi: {
      writesPerMinute: 2,
      readsPerMinute: 3,
      uploadsPerMinute: 8,
      failedKeysPerMinute: 2,
      pendingUploads: 2,
      pendingUploadMb: 1,
    },
  },
});

async function limitedWorld(testApp: TestApp, request: Request) {
  const lead = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const created = await send(lead, 'POST', '/companies', {
    name: `Rate limit customer ${++worlds}`,
    ownerId: lead.user.id,
  });
  expect(created.status).toBe(201);
  const company = created.body.data as Body;
  const contact = await send(lead, 'POST', '/contacts', {
    companyId: company.id,
    name: 'Test contact',
  });
  expect(contact.status).toBe(201);
  return {
    lead,
    company,
    alice: contact.body.data as Body,
    ...integrationRequests(lead, request),
  };
}

describe('API access limits', () => {
  const test = limited;
  test('keeps an API access to its own endpoints: neither the API document nor the CLI’s list is for it', async ({
    testApp,
    request,
  }) => {
    const w = await limitedWorld(testApp, request);
    const { secret } = await w.issue(w.company.id);
    for (const path of ['/swagger', '/cli/manifest', '/tickets']) {
      const response = await request(path, {
        headers: { 'x-api-key': secret },
      });
      expect(response.status).toBe(403);
      expect((await response.json()).error.reason).toBe('SCOPED_KEY_FORBIDDEN');
    }
  });

  test('limits ticket and message writes together and lets an unspent operation key through next minute', async ({
    testApp,
    request,
    connection,
  }) => {
    const w = await limitedWorld(testApp, request);
    const { secret, client } = await w.issue(w.company.id);
    const other = await w.issue(w.company.id, 'Another integration');
    const now = Date.now();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    try {
      const input = {
        title: 'First',
        description: 'Details',
        contactId: w.alice.id,
      };
      const first = await w.call(secret, 'POST', '/integration/tickets', input);
      expect(first.status).toBe(201);
      const messages = `/integration/tickets/${first.body.data.id}/messages`;
      expect(
        (await w.call(secret, 'POST', messages, { content: 'Allowed' })).status,
      ).toBe(201);

      const key = operationKey();
      const rejected = await w.call(
        secret,
        'POST',
        '/integration/tickets',
        {
          ...input,
          title: 'Refused ticket',
        },
        key,
      );
      const retryAfter = Math.ceil((60_000 - (now % 60_000)) / 1000);
      expect(rejected.status).toBe(429);
      expect(rejected.headers.get('Retry-After')).toBe(String(retryAfter));
      expect(rejected.body.error).toMatchObject({
        status: 'RESOURCE_EXHAUSTED',
        reason: 'RATE_LIMITED',
        metadata: { retryAfterSeconds: retryAfter, limit: 'write' },
      });
      const message = { content: 'Refused message' };
      const messageKey = operationKey();
      for (let index = 0; index < 2; index++) {
        const reply = await w.call(
          secret,
          'POST',
          messages,
          message,
          messageKey,
        );
        expect(reply.status).toBe(429);
        expect(reply.body.error.reason).toBe('RATE_LIMITED');
      }
      const visible = await w.call(secret, 'GET', messages);
      expect(visible.status).toBe(200);
      expect(visible.body.data.map((entry: Body) => entry.content)).toEqual([
        'Allowed',
      ]);
      const tickets = await w.call(secret, 'GET', '/integration/tickets');
      expect(tickets.body.data.map((ticket: Body) => ticket.title)).toEqual([
        'First',
      ]);

      const refusals = await connection.query
        .selectFrom('supportApiRefusals')
        .select(['status', 'reason', 'operation'])
        .where('clientId', '=', client.id)
        .execute();
      expect(refusals).toEqual([
        { status: 429, reason: 'RATE_LIMITED', operation: 'createTicket' },
      ]);
      const accesses = await send(w.lead, 'GET', '/supportApiClients');
      expect(
        accesses.body.data.find((row: Body) => row.id === client.id)
          .lastRefusal,
      ).toMatchObject(refusals[0]);
      expect(
        (
          await w.call(other.secret, 'POST', '/integration/tickets', {
            ...input,
            title: 'Independent access',
          })
        ).status,
      ).toBe(201);

      expect((await w.call(secret, 'GET', messages)).status).toBe(200);
      expect((await w.call(secret, 'GET', messages)).body.error).toMatchObject({
        reason: 'RATE_LIMITED',
        metadata: { limit: 'read' },
      });

      vi.setSystemTime(now + 60_000);
      const retry = await w.call(
        secret,
        'POST',
        '/integration/tickets',
        {
          ...input,
          title: 'Retry with changed input',
        },
        key,
      );
      expect(retry.status).toBe(201);
      expect(retry.headers.get('Idempotency-Replayed')).toBe('false');
      expect(retry.body.data.title).toBe('Retry with changed input');
      expect(
        (await w.call(secret, 'POST', messages, message, messageKey)).status,
      ).toBe(201);
      expect(
        (await w.call(secret, 'POST', messages, message, messageKey)).status,
      ).toBe(429);
      expect((await w.call(secret, 'GET', messages)).status).toBe(200);

      vi.setSystemTime(now + 120_000);
      const replay = await w.call(
        secret,
        'POST',
        messages,
        message,
        messageKey,
      );
      expect(replay.headers.get('Idempotency-Replayed')).toBe('true');
      expect(
        (await w.call(secret, 'POST', messages, message, messageKey)).status,
      ).toBe(201);
      expect(
        (await w.call(secret, 'POST', messages, message, messageKey)).status,
      ).toBe(429);
    } finally {
      vi.useRealTimers();
    }
  });

  test('limits unauthenticated requests at the connection address without throttling a valid key', async ({
    testApp,
    request,
    connection,
  }) => {
    const w = await limitedWorld(testApp, request);
    const { secret } = await w.issue(w.company.id);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now());
    try {
      const fromAddress = (
        forwarded: string,
        key = 'invalid',
        remoteAddress = '192.0.2.100',
      ) =>
        testApp.server.fetch(
          new Request(
            `http://localhost${testApp.publicBasePath}/api/integration/tickets`,
            {
              headers: { 'x-api-key': key, 'x-forwarded-for': forwarded },
            },
          ),
          { incoming: { socket: { remoteAddress } } },
        );
      expect((await fromAddress('192.0.2.1')).status).toBe(403);
      expect((await fromAddress('192.0.2.2', 'a'.repeat(64))).status).toBe(401);
      const refused = await fromAddress('192.0.2.3');
      expect(refused.status).toBe(429);
      expect(Number(refused.headers.get('Retry-After'))).toBeGreaterThan(0);
      expect((await refused.json()).error).toMatchObject({
        reason: 'RATE_LIMITED',
        metadata: { limit: 'auth' },
      });
      // Any made-up key from the address is refused before authentication; the real key, first used from
      // this address now, is recognized by the hash Better Auth stored and passes, then again.
      expect((await fromAddress('192.0.2.4')).status).toBe(429);
      expect((await fromAddress('192.0.2.5', 'b'.repeat(64))).status).toBe(429);
      expect((await fromAddress('192.0.2.3', secret)).status).toBe(200);
      expect((await fromAddress('192.0.2.3', secret)).status).toBe(200);
      // A key issued now, while this process already holds the keys it read, passes on its first use.
      const issued = await w.issue(w.company.id, 'ERP 2');
      expect((await fromAddress('192.0.2.6', issued.secret)).status).toBe(200);
      expect(
        (await fromAddress('192.0.2.3', 'invalid', '192.0.2.101')).status,
      ).toBe(403);
      expect(
        await connection.query
          .selectFrom('supportApiRateWindows')
          .select(['id', 'count'])
          .where('id', 'like', 'ip:%')
          .orderBy('id')
          .execute(),
      ).toEqual([
        { id: expect.stringMatching(/^ip:192\.0\.2\.100:auth:/), count: 2 },
        { id: expect.stringMatching(/^ip:192\.0\.2\.101:auth:/), count: 1 },
      ]);

      await connection.query
        .updateTable('companies')
        .set({ status: 'inactive' })
        .where('id', '=', w.company.id)
        .execute();
      // Requests from an inactive company can still reach the refusal log only within the access quota.
      expect((await fromAddress('192.0.2.3', secret)).status).toBe(403);
      const inactiveLimit = await fromAddress('192.0.2.3', secret);
      expect(inactiveLimit.status).toBe(429);
      expect((await inactiveLimit.json()).error.metadata.limit).toBe('read');
    } finally {
      vi.useRealTimers();
    }
  });

  test('refuses an address over its failed-key quota before authenticating any made-up key', async ({
    app,
  }) => {
    const database = app.container.resolve(databaseManagerToken);
    await holdKey(database, 'valid-used');
    await holdKey(database, 'valid-first');
    const { seen, call, windows } = stubIntegration(database, app.appName);
    const minute = Math.floor(Date.now() / 60_000) * 60_000 + 120_000;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(minute + 5_000);
    try {
      // A key that already worked from the shared address before it went over the quota.
      expect((await call('valid-used')).status).toBe(200);
      // Up to the quota a failed key is answered as before.
      expect((await call('wrong-1')).status).toBe(401);
      expect((await call('wrong-2')).status).toBe(401);
      // The first failure past the quota still has to be authenticated to be known.
      const over = await call('wrong-3');
      expect(over.status).toBe(429);
      expect(over.headers.get('Retry-After')).toBe('55');
      expect(seen).toHaveLength(4);
      const counted = await windows();
      expect(counted).toEqual([
        { id: `ip:198.51.100.7:auth:${minute}`, count: 2 },
      ]);

      // A hundred random keys, whatever the forwarded headers claim, are refused before authentication
      // and without a write.
      for (let i = 0; i < 100; i++) {
        const refused = await call(randomUUID(), undefined, {
          'x-forwarded-for': `203.0.113.${i}`,
          'x-real-ip': `203.0.113.${i}`,
        });
        expect(refused.status).toBe(429);
        expect((await refused.json()).error).toMatchObject({
          reason: 'RATE_LIMITED',
          metadata: { limit: 'auth' },
        });
      }
      // Without a key at all as well.
      expect((await call('')).status).toBe(429);
      expect(seen).toHaveLength(4);
      expect(await windows()).toEqual(counted);

      // Valid keys behind the same address still reach authentication, used before or not.
      expect((await call('valid-used')).status).toBe(200);
      expect((await call('valid-first')).status).toBe(200);
      // Another address is not held.
      expect((await call('wrong-1', '198.51.100.8')).status).toBe(401);
      expect(seen).toEqual([
        'valid-used',
        'wrong-1',
        'wrong-2',
        'wrong-3',
        'valid-used',
        'valid-first',
        'wrong-1',
      ]);

      // In the next window a failed key is authenticated and counted afresh.
      vi.setSystemTime(minute + 65_000);
      expect((await call('wrong-1')).status).toBe(401);
      expect(seen).toHaveLength(8);
      expect(await windows()).toContainEqual({
        id: `ip:198.51.100.7:auth:${minute + 60_000}`,
        count: 1,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  test('holds an address only until the end of the window that refused it when the request crosses the minute', async ({
    app,
  }) => {
    const database = app.container.resolve(databaseManagerToken);
    const minute = Math.floor(Date.now() / 60_000) * 60_000 + 120_000;
    let crossing = false;
    // Once armed, the next query the request builds moves the clock into the next minute, as when the
    // failure is counted in the minute's last moment and the request finishes after it.
    const crossingDatabase = {
      connection: () => {
        const connection = database.connection();
        return new Proxy(connection, {
          get(target, property) {
            if (property === 'query' && crossing) {
              crossing = false;
              vi.setSystemTime(minute + 60_000 + 1);
            }
            const value: unknown = Reflect.get(target, property, target);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        });
      },
    } as unknown as DatabaseManager;
    const { seen, call } = stubIntegration(
      crossingDatabase,
      app.appName,
      '198.51.100.30',
      () => {
        if (Date.now() === minute + 60_000 - 1) crossing = true;
      },
    );
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(minute + 5_000);
    try {
      expect((await call('wrong')).status).toBe(401);
      expect((await call('wrong')).status).toBe(401);
      vi.setSystemTime(minute + 60_000 - 1);
      const over = await call('wrong');
      expect(over.status).toBe(429);
      expect(over.headers.get('Retry-After')).toBe('1');
      expect(Date.now()).toBe(minute + 60_000 + 1);

      // In the next minute the key is authenticated and counted afresh instead of being refused again.
      expect((await call('wrong')).status).toBe(401);
      expect(seen).toHaveLength(4);
    } finally {
      vi.useRealTimers();
    }
  });

  test('lets a key issued in another process through within a second and stops a replaced one as soon', async ({
    app,
  }) => {
    const database = app.container.resolve(databaseManagerToken);
    const oldKeyId = await holdKey(database, 'valid-old');
    const { seen, call } = stubIntegration(
      database,
      app.appName,
      '198.51.100.40',
    );
    const minute = Math.floor(Date.now() / 60_000) * 60_000 + 120_000;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(minute + 5_000);
    try {
      expect((await call('wrong-1')).status).toBe(401);
      expect((await call('wrong-2')).status).toBe(401);
      expect((await call('wrong-3')).status).toBe(429);
      // The address is held and this process has read the keys.
      expect((await call('valid-old')).status).toBe(200);
      expect(seen).toHaveLength(4);

      // Another process issues a key a moment later and the caller uses it at once: it is asked to retry
      // after a second, not at the window's end, and passes then.
      vi.setSystemTime(minute + 5_100);
      await holdKey(database, 'valid-new');
      const early = await call('valid-new');
      expect(early.status).toBe(429);
      expect(early.headers.get('Retry-After')).toBe('1');
      vi.setSystemTime(minute + 6_100);
      expect((await call('valid-new')).status).toBe(200);
      expect(seen).toHaveLength(5);

      // Another process replaces the old key's value. Retried alone, with no other unknown key arriving, the
      // old value is authenticated at most until the keys are read again, then refused before that.
      await database
        .connection()
        .query.updateTable('apikey')
        .set({ key: hashApiKey('valid-replacement') })
        .where('id', '=', oldKeyId)
        .execute();
      vi.setSystemTime(minute + 7_100);
      for (let i = 0; i < 3; i++)
        expect((await call('valid-old')).status).toBe(429);
      expect(seen).toHaveLength(5);
      expect((await call('valid-replacement')).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  test('a key issued or revoked in this process is known to a held address at once', async ({
    app,
  }) => {
    const database = app.container.resolve(databaseManagerToken);
    const keyId = await holdKey(database, 'valid-before');
    const { seen, call } = stubIntegration(
      database,
      app.appName,
      '198.51.100.50',
    );
    const minute = Math.floor(Date.now() / 60_000) * 60_000 + 120_000;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(minute + 5_000);
    try {
      for (const key of ['wrong-1', 'wrong-2', 'wrong-3']) await call(key);
      expect((await call('valid-before')).status).toBe(200);
      // Within the same millisecond the keys were read in, the change is seen once it is announced.
      await holdKey(database, 'valid-issued');
      apiAccessKeysChanged();
      expect((await call('valid-issued')).status).toBe(200);
      await database
        .connection()
        .query.updateTable('apikey')
        .set({ enabled: false })
        .where('id', '=', keyId)
        .execute();
      apiAccessKeysChanged();
      expect((await call('valid-before')).status).toBe(429);
      expect(seen).toEqual([
        'wrong-1',
        'wrong-2',
        'wrong-3',
        'valid-before',
        'valid-issued',
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  test('requests already authenticating when an address is held are refused without a count of their own', async ({
    app,
  }) => {
    const database = app.container.resolve(databaseManagerToken);
    const address = '198.51.100.60';
    let release!: () => void;
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    let gated = true;
    const gate = () => (gated ? released : undefined);
    // Two route instances, each with its own guard, over one rate table: two processes.
    const first = stubIntegration(database, app.appName, address, gate);
    const second = stubIntegration(database, app.appName, address, gate);
    const minute = Math.floor(Date.now() / 60_000) * 60_000 + 120_000;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(minute + 5_000);
    try {
      // Eight made-up keys arrive together, four at each process, before either has refused the address.
      const burst = Array.from({ length: 8 }, (_, i) =>
        (i % 2 ? second : first).call(`wrong-${i}`),
      );
      await vi.waitFor(() =>
        expect(first.seen.length + second.seen.length).toBe(8),
      );
      gated = false;
      release();
      const statuses = (await Promise.all(burst)).map((r) => r.status);
      expect(statuses.filter((status) => status === 401)).toHaveLength(2);
      expect(statuses.filter((status) => status === 429)).toHaveLength(6);
      expect(await first.windows()).toEqual([
        { id: `ip:${address}:auth:${minute}`, count: 2 },
      ]);

      // Each process refused the address itself, so from now on neither authenticates a made-up key.
      for (let i = 0; i < 50; i++) {
        expect((await first.call(randomUUID())).status).toBe(429);
        expect((await second.call(randomUUID())).status).toBe(429);
      }
      expect(first.seen.length + second.seen.length).toBe(8);
      expect(await first.windows()).toEqual([
        { id: `ip:${address}:auth:${minute}`, count: 2 },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  test('reads the known key hashes at most once per refresh interval and keeps the latest hold', async () => {
    let loads = 0;
    let hashes = new Set([hashApiKey('valid')]);
    const guard = new FailedKeyGuard(async () => {
      loads++;
      return hashes;
    }, 1_000);
    const start = 1_000_000_040_000;
    expect(guard.blockedFor('192.0.2.1', start)).toBeNull();
    guard.block('192.0.2.1', start);
    guard.block('192.0.2.2', start);
    expect(guard.blockedFor('192.0.2.1', start)).toBe(40);
    expect(guard.blockedFor('192.0.2.3', start)).toBeNull();

    // Made-up keys read the hashes once per interval, however many arrive, including at the same moment.
    const made = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        guard.isKnownKey(`made-${i}`, start),
      ),
    );
    expect(made.every((known) => !known)).toBe(true);
    for (let i = 0; i < 50; i++)
      expect(await guard.isKnownKey(`more-${i}`, start + 999)).toBe(false);
    expect(loads).toBe(1);
    expect(await guard.isKnownKey('valid', start + 999)).toBe(true);
    expect(loads).toBe(1);

    // A key found in the hashes reads them again once they are old too, so a removed value drops out.
    hashes = new Set([hashApiKey('issued')]);
    expect(await guard.isKnownKey('valid', start + 1_000)).toBe(false);
    expect(await guard.isKnownKey('issued', start + 1_000)).toBe(true);
    expect(loads).toBe(2);

    // A change announced while a read is under way is not answered from that read.
    const reads: ((hashes: Set<string>) => void)[] = [];
    const slow = new FailedKeyGuard(
      () => new Promise<Set<string>>((resolve) => reads.push(resolve)),
      1_000,
    );
    const before = slow.isKnownKey('late', start);
    apiAccessKeysChanged();
    const after = slow.isKnownKey('late', start);
    expect(reads).toHaveLength(2);
    reads[0](new Set());
    reads[1](new Set([hashApiKey('late')]));
    expect(await before).toBe(false);
    expect(await after).toBe(true);

    // A refusal from the earlier window that finishes late keeps the later hold.
    guard.block('192.0.2.5', start + 40_000);
    guard.block('192.0.2.5', start + 39_999);
    expect(guard.blockedFor('192.0.2.5', start + 40_001)).toBe(60);

    // At the window's end the holds are gone, and a new hold drops the expired ones.
    expect(guard.blockedFor('192.0.2.1', start + 40_000)).toBeNull();
    guard.block('192.0.2.4', start + 40_000);
    expect(
      (guard as unknown as { blocked: Map<string, number> }).blocked.size,
    ).toBe(2);
  });

  test('caps live unattached file count and bytes and frees quota on attachment and expiry', async ({
    testApp,
    request,
    connection,
  }) => {
    const w = await limitedWorld(testApp, request);
    const { secret } = await w.issue(w.company.id);
    const other = await w.issue(w.company.id, 'Another uploader');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now());
    try {
      const upload = async (key = secret, bytes = 5) => {
        const form = new FormData();
        form.append(
          'file',
          new File(['a'.repeat(bytes)], 'report.txt', { type: 'text/plain' }),
        );
        const response = await request('/integration/files', {
          method: 'POST',
          headers: { 'x-api-key': key },
          body: form,
        });
        return {
          status: response.status,
          headers: response.headers,
          body: (await response.json()) as Body,
        };
      };
      const quota = async (bytes?: number) => {
        const response = await upload(secret, bytes);
        expect(response.status).toBe(429);
        expect(response.headers.get('Retry-After')).toBeNull();
        expect(response.body.error.reason).toBe('PENDING_UPLOADS_FULL');
      };
      const first = await upload(secret, 700_000);
      expect(first.status).toBe(201);
      await quota(400_000);
      const second = await upload();
      expect(second.status).toBe(201);
      await quota();
      expect((await upload(other.secret)).status).toBe(201);
      const ticket = await w.call(secret, 'POST', '/integration/tickets', {
        title: 'With an attachment',
        description: 'Report',
        contactId: w.alice.id,
        fileIds: [first.body.data.id],
      });
      expect(ticket.status).toBe(201);
      const third = await upload(secret, 700_000);
      expect(third.status).toBe(201);
      await quota();
      await connection.query
        .updateTable('supportFiles')
        .set({ createdAt: new Date(Date.now() - 25 * 3600_000) })
        .where('id', '=', third.body.data.id)
        .execute();
      expect((await upload(secret, 700_000)).status).toBe(201);
      await quota(); // Eighth upload attempt uses the last slot in this minute.

      // The frequency refusal takes precedence over multipart validation and creates no file.
      const rate = await w.call(secret, 'POST', '/integration/files', {});
      expect(rate.status).toBe(429);
      expect(rate.body.error).toMatchObject({
        reason: 'RATE_LIMITED',
        metadata: { limit: 'upload' },
      });
      expect((await w.call(secret, 'GET', '/integration/tickets')).status).toBe(
        200,
      );
      expect(
        await connection.query
          .selectFrom('supportFiles')
          .select('id')
          .execute(),
      ).toHaveLength(5);
    } finally {
      vi.useRealTimers();
    }
  });

  test('atomically takes exactly the quota and claims the first refusal once under contention', async ({
    connection,
  }) => {
    const start = 1_800_000_000_000;
    await connection.query
      .insertInto('supportApiRateWindows')
      .values({
        id: 'expired:write:1799999640000',
        count: 1,
        windowStart: new Date(start - 360_000),
      })
      .execute();
    const scope = randomUUID();
    const decisions = await Promise.all(
      Array.from({ length: 15 }, () =>
        take(connection, scope, 'write', 10, start),
      ),
    );
    expect(decisions.filter((decision) => decision.allowed)).toHaveLength(10);
    expect(
      decisions.filter(
        (decision) => !decision.allowed && decision.firstRefusal,
      ),
    ).toHaveLength(1);
    expect(
      await connection.query
        .selectFrom('supportApiRateWindows')
        .select(['id', 'count'])
        .where('id', 'like', `${scope}:%`)
        .execute(),
    ).toEqual([{ id: `${scope}:write:${start}`, count: 10 }]);
    expect(
      await connection.query
        .selectFrom('supportApiRateWindows')
        .where('id', '=', 'expired:write:1799999640000')
        .exists(),
    ).toBe(false);
  });
});
