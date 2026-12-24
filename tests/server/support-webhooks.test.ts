import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { secretsServiceToken } from '@nocobase/app-server/secrets';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, beforeEach, expect, vi } from 'vitest';

import { supportWebhooksToken } from '../../server/providers/support-webhooks.js';
import {
  SupportWebhookService,
  webhookSignature,
} from '../../server/providers/support-webhooks/service.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

const test = createAppTest({
  createServer: createSupportTestServer,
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
    // The receiver below listens on this machine.
    supportWebhooks: { allowPrivateTargets: true },
  },
});

type TestApp = Parameters<typeof signIn>[0];
type Session = Awaited<ReturnType<typeof signIn>>;
type Body = Record<string, any>;
type Request = (path: string, init?: RequestInit) => Promise<Response>;
interface Received {
  readonly path: string;
  readonly headers: Record<string, string | string[] | undefined>;
  readonly raw: string;
  readonly body: Body;
}

const operationKey = () => `${Date.now()}.${randomUUID()}`;

// One receiver for the file; a test says how it answers and reads what arrived at a path of its own.
let receiver: Server;
let base: string;
const received: Received[] = [];
let answer = 200;

beforeAll(async () => {
  receiver = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      received.push({
        path: request.url ?? '',
        headers: request.headers,
        raw,
        body: JSON.parse(raw) as Body,
      });
      response.statusCode = answer;
      response.end();
    });
  });
  await new Promise<void>((resolve) => {
    receiver.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise((resolve) => receiver.close(resolve));
});
beforeEach(() => {
  answer = 200;
});

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: Body }> {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': operationKey(),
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

const ALL_EVENTS = [
  'ticket.created',
  'ticket.statusChanged',
  'message.created',
];
let worlds = 0;

async function world(testApp: TestApp, request: Request) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `hooklead${n}`, [
    'support-supervisor',
  ]);
  const agent = await person(testApp, admin, `hookagent${n}`, [
    'support-agent',
  ]);
  const companyOf = async (name: string) =>
    (await send(lead, 'POST', '/companies', { name, ownerId: lead.user.id }))
      .body.data as Body;
  const company = await companyOf(`推送客户${n}`);
  const alice = (
    await send(lead, 'POST', '/contacts', {
      name: `Alice${n}`,
      companyId: company.id,
      email: `hook-alice${n}@customer.test`,
    })
  ).body.data as Body;
  const created = await send(lead, 'POST', '/supportApiClients', {
    name: 'ERP',
    companyId: company.id,
  });
  expect(created.status).toBe(201);
  const client = created.body.data.client as Body;
  const key = created.body.data.secret as string;
  const path = `/hook-${n}`;
  const url = `${base}${path}`;
  const hook = (events = ALL_EVENTS, enabled = true) =>
    send(lead, 'PUT', `/supportApiClients/${client.id as string}/webhook`, {
      url,
      events,
      enabled,
    });
  const call = async (method: string, target: string, body?: unknown) => {
    const response = await request(target, {
      method,
      headers: {
        'x-api-key': key,
        'content-type': 'application/json',
        'Idempotency-Key': operationKey(),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: (text ? JSON.parse(text) : undefined) as Body,
    };
  };
  const newTicket = async () =>
    (
      await call('POST', '/integration/tickets', {
        title: '推送',
        description: '开始',
        contactId: alice.id,
        externalId: `EXT-${randomUUID()}`,
      })
    ).body.data as Body;
  return {
    admin,
    lead,
    agent,
    company,
    companyOf,
    alice,
    client,
    hook,
    call,
    newTicket,
    arrived: () => received.filter((item) => item.path === path),
    url,
  };
}

const drain = (app: { container: { resolve: (token: any) => any } }) =>
  app.container.resolve(supportWebhooksToken).drain() as Promise<void>;

test('only who may manage access sets a webhook; the secret is shown once and kept sealed', async ({
  testApp,
  request,
  connection,
}) => {
  const w = await world(testApp, request);
  const path = `/supportApiClients/${w.client.id as string}/webhook`;
  expect((await request(path, { method: 'PUT' })).status).toBe(401);
  expect(
    (
      await send(w.agent, 'PUT', path, {
        url: w.url,
        events: ALL_EVENTS,
        enabled: true,
      })
    ).status,
  ).toBe(403);
  expect((await send(w.agent, 'POST', `${path}/test`)).status).toBe(403);
  expect(
    (
      await send(
        w.agent,
        'GET',
        `/supportApiClients/${w.client.id as string}/webhookDeliveries`,
      )
    ).status,
  ).toBe(403);

  const first = await w.hook();
  expect(first.status).toBe(200);
  const secret = first.body.data.secret as string;
  expect(secret.startsWith('whsec_')).toBe(true);
  expect(first.body.data.client.webhook).toMatchObject({
    url: w.url,
    events: ALL_EVENTS,
    enabled: true,
  });
  const second = await w.hook();
  expect(second.body.data.secret).toBeNull();
  const stored = await connection.query
    .selectFrom('supportApiClients')
    .select('webhookSecret')
    .where('id', '=', w.client.id as string)
    .executeTakeFirstOrThrow();
  expect(String(stored.webhookSecret)).not.toContain(secret);
  const listed = await send(w.lead, 'GET', '/supportApiClients');
  expect(JSON.stringify(listed.body)).not.toContain(secret);
  expect(JSON.stringify(listed.body)).not.toContain(
    String(stored.webhookSecret),
  );

  for (const url of [
    'not a url',
    'ftp://example.test/x',
    'https://a:b@example.test/',
  ])
    expect(
      (
        await send(w.lead, 'PUT', path, {
          url,
          events: ALL_EVENTS,
          enabled: true,
        })
      ).body.error.reason,
    ).toBe('WEBHOOK_URL_INVALID');
  expect(
    (await send(w.lead, 'PUT', path, { url: w.url, events: [], enabled: true }))
      .status,
  ).toBe(400);
});

test('a change the customer can see is told, signed and without the conversation; internal work is not', async ({
  app,
  testApp,
  request,
}) => {
  const w = await world(testApp, request);
  const secret = (await w.hook()).body.data.secret as string;
  const ticket = await w.newTicket();
  await drain(app);
  expect(w.arrived()).toHaveLength(1);
  const created = w.arrived()[0];
  expect(created.body).toMatchObject({
    type: 'ticket.created',
    ticket: { id: ticket.id, externalId: ticket.externalId },
  });
  expect(created.headers['x-nocosupport-event']).toBe('ticket.created');
  expect(created.headers['x-nocosupport-delivery']).toBe(created.body.id);
  const timestamp = created.headers['x-nocosupport-timestamp'] as string;
  expect(created.headers['x-nocosupport-signature']).toBe(
    `v1=${webhookSignature(secret, timestamp, created.raw)}`,
  );

  // A reply is told by reference; a note is not told at all.
  await send(w.lead, 'POST', `/tickets/${ticket.id as string}/entries`, {
    type: 'note',
    content: '内部备注',
  });
  await drain(app);
  expect(w.arrived()).toHaveLength(1);
  const replied = await send(
    w.lead,
    'POST',
    `/tickets/${ticket.id as string}/entries`,
    {
      type: 'reply',
      content: '请确认型号',
      then: { transition: 'pause' },
    },
  );
  expect(replied.status).toBe(201);
  await drain(app);
  const afterReply = w.arrived().slice(1);
  expect(afterReply.map((item) => item.body.type).sort()).toEqual([
    'message.created',
    'ticket.statusChanged',
  ]);
  const message = afterReply.find(
    (item) => item.body.type === 'message.created',
  )!;
  expect(message.body.message.kind).toBe('support');
  expect(message.raw).not.toContain('请确认型号');
  // The id is the one the API lists, so the receiver can read it back.
  const listed = await w.call(
    'GET',
    `/integration/tickets/${ticket.id as string}/messages`,
  );
  expect((listed.body.data as Body[]).map(({ id }) => id)).toContain(
    message.body.message.id,
  );
  expect(
    afterReply.find((item) => item.body.type === 'ticket.statusChanged')!.body
      .status,
  ).toEqual({ from: 'inProgress', to: 'waitingForYou' });

  // The customer answers: told as theirs, and the status moves back.
  await w.call('POST', `/integration/tickets/${ticket.id as string}/messages`, {
    content: 'X100',
  });
  await drain(app);
  const afterAnswer = w.arrived().slice(3);
  expect(afterAnswer.map((item) => item.body.type).sort()).toEqual([
    'message.created',
    'ticket.statusChanged',
  ]);
  expect(
    afterAnswer.find((item) => item.body.type === 'message.created')!.body
      .message.kind,
  ).toBe('customer');
  expect(
    afterAnswer.find((item) => item.body.type === 'ticket.statusChanged')!.body
      .status,
  ).toEqual({ from: 'waitingForYou', to: 'inProgress' });

  // A ticket entered by hand is not this access's to hear about.
  const before = w.arrived().length;
  const manual = await send(w.lead, 'POST', '/tickets', {
    title: '内部',
    companyId: w.company.id,
    contactId: w.alice.id,
    priority: 'normal',
  });
  expect(manual.status).toBe(201);
  await send(
    w.lead,
    'POST',
    `/tickets/${manual.body.data.id as string}/entries`,
    {
      type: 'reply',
      content: '手动',
    },
  );
  await drain(app);
  expect(w.arrived()).toHaveLength(before);
});

test('only the subscribed events are written, and a change of status the customer cannot tell is not told', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  const w = await world(testApp, request);
  await w.hook(['message.created']);
  const ticket = await w.newTicket();
  await send(w.lead, 'POST', `/tickets/${ticket.id as string}/entries`, {
    type: 'reply',
    content: '一',
    then: { transition: 'pause' },
  });
  const rows = await connection.query
    .selectFrom('supportWebhookDeliveries')
    .select('event')
    .where('clientId', '=', w.client.id as string)
    .execute();
  expect(rows.map(({ event }) => event)).toEqual(['message.created']);
  await drain(app);

  await w.hook(['ticket.statusChanged']);
  const open = await w.newTicket();
  const state = (await send(w.lead, 'GET', `/tickets/${open.id as string}`))
    .body.data;
  // Postponing reads "in progress" to the customer, as open does.
  const postponed = await send(
    w.lead,
    'POST',
    `/lifecycles/tickets/${open.id as string}/fire`,
    {
      transition: 'pause',
      input: {
        substatusId: 'substatus-scheduled',
        pausedUntil: new Date(Date.now() + 86_400_000).toISOString(),
      },
      requestId: randomUUID(),
      expectVersion: state.version,
    },
  );
  expect(postponed.status).toBe(200);
  const statusRows = await connection.query
    .selectFrom('supportWebhookDeliveries')
    .select('id')
    .where('ticketId', '=', open.id as string)
    .execute();
  expect(statusRows).toEqual([]);
});

test('narrowing a webhook drops queued notices and retries and rechecks claimed notices before sending', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  const w = await world(testApp, request);
  await w.hook();
  answer = 503;
  await w.newTicket();
  await drain(app);
  expect(w.arrived()).toHaveLength(1);
  answer = 200;

  const ticket = await w.newTicket();
  const reply = await send(
    w.lead,
    'POST',
    `/tickets/${ticket.id as string}/entries`,
    {
      type: 'reply',
      content: 'Checking',
      then: { transition: 'pause' },
    },
  );
  expect(reply.status).toBe(201);
  // A worker already claimed the status change, so the configuration save cannot cancel it.
  await connection.query
    .updateTable('supportWebhookDeliveries')
    .set({ state: 'delivering', claimedUntil: new Date(Date.now() - 1000) })
    .where('clientId', '=', w.client.id as string)
    .where('event', '=', 'ticket.statusChanged')
    .execute();

  expect((await w.hook(['message.created'])).status).toBe(200);
  const creations = await connection.query
    .selectFrom('supportWebhookDeliveries')
    .select(['state', 'attempts', 'nextAttemptAt'])
    .where('clientId', '=', w.client.id as string)
    .where('event', '=', 'ticket.created')
    .orderBy('attempts', 'asc')
    .execute();
  expect(creations).toEqual([
    { state: 'cancelled', attempts: 0, nextAttemptAt: null },
    { state: 'cancelled', attempts: 1, nextAttemptAt: null },
  ]);
  await drain(app);
  expect(
    w
      .arrived()
      .slice(1)
      .map(({ body }) => body.type),
  ).toEqual(['message.created']);
  const status = await connection.query
    .selectFrom('supportWebhookDeliveries')
    .select(['state', 'attempts'])
    .where('clientId', '=', w.client.id as string)
    .where('event', '=', 'ticket.statusChanged')
    .executeTakeFirstOrThrow();
  expect(status).toEqual({ state: 'cancelled', attempts: 0 });
});

test('a failure is retried with a growing wait, gives up after eight tries, and can be sent again', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  const w = await world(testApp, request);
  await w.hook();
  answer = 500;
  await w.newTicket();
  const row = () =>
    connection.query
      .selectFrom('supportWebhookDeliveries')
      .selectAll()
      .where('clientId', '=', w.client.id as string)
      .executeTakeFirstOrThrow();
  await drain(app);
  let delivery = await row();
  expect(delivery).toMatchObject({
    state: 'pending',
    attempts: 1,
    lastStatusCode: 500,
    lastError: 'BAD_STATUS',
  });
  const wait =
    new Date(delivery.nextAttemptAt as string).getTime() - Date.now();
  expect(wait).toBeGreaterThan(30_000);
  expect(wait).toBeLessThanOrEqual(60_000);
  // Not due yet: nothing is sent.
  await drain(app);
  expect(w.arrived()).toHaveLength(1);

  const due = () =>
    connection.query
      .updateTable('supportWebhookDeliveries')
      .set({ nextAttemptAt: new Date(Date.now() - 1000) })
      .where('id', '=', delivery.id as string)
      .execute();
  for (let attempt = 2; attempt <= 8; attempt += 1) {
    await due();
    await drain(app);
  }
  delivery = await row();
  expect(delivery).toMatchObject({ state: 'failed', attempts: 8 });
  expect(delivery.nextAttemptAt).toBeNull();
  expect(w.arrived()).toHaveLength(8);
  await drain(app);
  expect(w.arrived()).toHaveLength(8);

  const log = await send(
    w.lead,
    'GET',
    `/supportApiClients/${w.client.id as string}/webhookDeliveries`,
  );
  expect(log.body.meta.total).toBe(1);
  expect(log.body.data[0]).toMatchObject({
    state: 'failed',
    attempts: 8,
    statusCode: 500,
    error: 'BAD_STATUS',
  });

  // Sent again by hand, and the same notice arrives under the same id.
  answer = 200;
  const retried = await send(
    w.lead,
    'POST',
    `/supportApiClients/${w.client.id as string}/webhookDeliveries/${delivery.id as string}/retry`,
  );
  expect(retried.status).toBe(204);
  await drain(app);
  delivery = await row();
  expect(delivery.state).toBe('delivered');
  expect(w.arrived().at(-1)!.body.id).toBe(delivery.id);
  const again = await send(
    w.lead,
    'POST',
    `/supportApiClients/${w.client.id as string}/webhookDeliveries/${delivery.id as string}/retry`,
  );
  expect(again.status).toBe(409);
  expect(again.body.error.reason).toBe('WEBHOOK_DELIVERY_NOT_FAILED');
});

test('two runs send a notice once, and a claim its process lost is picked up', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  const w = await world(testApp, request);
  await w.hook();
  await w.newTicket();
  const service = app.container.resolve(supportWebhooksToken);
  // A second process is a second service over the same table: the claim keeps it to one send.
  const other = new SupportWebhookService(
    app.container.resolve(databaseManagerToken),
    app.container.resolve(secretsServiceToken),
    true,
    { warn: () => undefined },
  );
  await Promise.all([service.drain(), service.drain(), other.drain()]);
  expect(w.arrived()).toHaveLength(1);

  await w.newTicket();
  const expire = () =>
    connection.query
      .updateTable('supportWebhookDeliveries')
      .set({
        state: 'delivering',
        claimedUntil: new Date(Date.now() - 1000),
      })
      .where('clientId', '=', w.client.id as string)
      .where('state', 'in', ['pending', 'delivering'])
      .execute();
  await expire();
  // Both workers have read the same expired lease before either writes a new one.
  const expired = await connection.query
    .selectFrom('supportWebhookDeliveries')
    .selectAll()
    .where('clientId', '=', w.client.id as string)
    .where('state', '=', 'delivering')
    .executeTakeFirstOrThrow();
  const now = new Date();
  const claims = await Promise.all([
    service['claim'](expired, now),
    other['claim'](expired, new Date(now.getTime() + 1000)),
  ]);
  expect(claims.filter(Boolean)).toHaveLength(1);
  await expire();
  await Promise.all([service.drain(), other.drain()]);
  expect(w.arrived()).toHaveLength(2);
});

test('a test notice answers how it went; off, removed or revoked means nothing more is owed', async ({
  app,
  testApp,
  request,
  connection,
  onTestFinished,
}) => {
  const w = await world(testApp, request);
  const clientPath = `/supportApiClients/${w.client.id as string}`;
  expect(
    (await send(w.lead, 'POST', `${clientPath}/webhook/test`)).body.error
      .reason,
  ).toBe('WEBHOOK_NOT_SET');
  const secret = (await w.hook()).body.data.secret as string;

  const ok = await send(w.lead, 'POST', `${clientPath}/webhook/test`);
  expect(ok.body.data).toEqual({
    delivered: true,
    statusCode: 200,
    error: null,
  });
  expect(w.arrived().at(-1)!.body.type).toBe('ping');
  answer = 503;
  const bad = await send(w.lead, 'POST', `${clientPath}/webhook/test`);
  expect(bad.body.data).toEqual({
    delivered: false,
    statusCode: 503,
    error: 'BAD_STATUS',
  });
  answer = 200;
  // A failed test is not retried.
  const failedPing = await connection.query
    .selectFrom('supportWebhookDeliveries')
    .select('state')
    .where('clientId', '=', w.client.id as string)
    .where('lastStatusCode', '=', 503)
    .executeTakeFirstOrThrow();
  expect(failedPing.state).toBe('failed');

  // A new secret signs what is sent from now on.
  const rotated = await send(
    w.lead,
    'POST',
    `${clientPath}/webhook/rotateSecret`,
  );
  const fresh = rotated.body.data.secret as string;
  expect(fresh).not.toBe(secret);
  await send(w.lead, 'POST', `${clientPath}/webhook/test`);
  const signed = w.arrived().at(-1)!;
  expect(signed.headers['x-nocosupport-signature']).toBe(
    `v1=${webhookSignature(fresh, signed.headers['x-nocosupport-timestamp'] as string, signed.raw)}`,
  );

  const states = async () =>
    (
      await connection.query
        .selectFrom('supportWebhookDeliveries')
        .select('state')
        .where('clientId', '=', w.client.id as string)
        .where('event', '=', 'ticket.created')
        .execute()
    ).map(({ state }) => state);

  // The provider drains every five seconds; one landing between a ticket and what follows it would claim or send the
  // notice first, so the timer finds nothing to do until the test drains by itself.
  await drain(app);
  const timer = vi
    .spyOn(app.container.resolve(supportWebhooksToken), 'drain')
    .mockResolvedValue(undefined);
  onTestFinished(() => timer.mockRestore());

  // Turned off with something owed: dropped, and new changes owe nothing.
  await w.newTicket();
  await w.hook(ALL_EVENTS, false);
  expect(await states()).toEqual(['cancelled']);
  await w.newTicket();
  expect(await states()).toEqual(['cancelled']);

  // A delivery already claimed when access is revoked goes no further.
  await w.hook();
  await w.newTicket();
  const sent = w.arrived().length;
  expect((await send(w.lead, 'DELETE', clientPath)).status).toBe(204);
  timer.mockRestore();
  await drain(app);
  expect(w.arrived()).toHaveLength(sent);
  expect(await states()).toEqual(['cancelled', 'cancelled']);
  expect(
    (
      await send(w.lead, 'PUT', `${clientPath}/webhook`, {
        url: w.url,
        events: ALL_EVENTS,
        enabled: true,
      })
    ).body.error.reason,
  ).toBe('API_CLIENT_REVOKED');
});

test('with private targets not allowed, a saved address that is one is not called', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  const w = await world(testApp, request);
  await w.hook();
  await w.newTicket();
  const strict = new SupportWebhookService(
    app.container.resolve(databaseManagerToken),
    app.container.resolve(secretsServiceToken),
    false,
    { warn: () => undefined },
  );
  await strict.drain();
  expect(w.arrived()).toEqual([]);
  const row = await connection.query
    .selectFrom('supportWebhookDeliveries')
    .selectAll()
    .where('clientId', '=', w.client.id as string)
    .executeTakeFirstOrThrow();
  expect(row).toMatchObject({
    state: 'pending',
    attempts: 1,
    lastError: 'TARGET_BLOCKED',
    lastStatusCode: null,
  });
  const result = await strict.sendTest(w.client.id as string);
  expect(result).toEqual({
    delivered: false,
    statusCode: null,
    error: 'TARGET_BLOCKED',
  });
});

test('removing a webhook keeps its log; finished deliveries go after a month', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  const w = await world(testApp, request);
  const clientPath = `/supportApiClients/${w.client.id as string}`;
  await w.hook();
  await w.newTicket();
  await drain(app);
  expect((await send(w.lead, 'DELETE', `${clientPath}/webhook`)).status).toBe(
    204,
  );
  const view = await send(w.lead, 'GET', '/supportApiClients');
  expect(
    (view.body.data as Body[]).find(({ id }) => id === w.client.id)!.webhook,
  ).toBeNull();
  const log = await send(w.lead, 'GET', `${clientPath}/webhookDeliveries`);
  expect(log.body.meta.total).toBe(1);

  const service = app.container.resolve(supportWebhooksToken);
  await service.prune(new Date(Date.now() + 29 * 86_400_000));
  expect(
    await connection.query
      .selectFrom('supportWebhookDeliveries')
      .select('id')
      .where('clientId', '=', w.client.id as string)
      .execute(),
  ).toHaveLength(1);
  await service.prune(new Date(Date.now() + 31 * 86_400_000));
  expect(
    await connection.query
      .selectFrom('supportWebhookDeliveries')
      .select('id')
      .where('clientId', '=', w.client.id as string)
      .execute(),
  ).toEqual([]);
});
