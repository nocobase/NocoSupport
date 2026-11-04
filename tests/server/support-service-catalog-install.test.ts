import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { createStandaloneServer } from '../../server/standalone.js';

// Without sample data the service catalog is the provider's to build: it starts empty, and its first service becomes
// the default new tickets fall back to.
const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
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
    body: text ? (JSON.parse(text) as Record<string, any>) : undefined,
  };
}

test('an installation without sample data starts with an empty catalog', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const credentials = {
    name: 'lead',
    username: 'lead',
    email: 'lead@example.test',
    password: 'Support-test-123!',
  };
  expect(
    (
      await send(admin, 'POST', '/users', {
        ...credentials,
        roleScopes: { app: ['support-supervisor'] },
      })
    ).status,
  ).toBe(201);
  const lead = await signIn(testApp, {
    username: credentials.username,
    password: credentials.password,
  });

  expect((await send(lead, 'GET', '/services')).body!.data).toEqual([]);

  const created = await send(lead, 'POST', '/services', {
    name: 'Standard support',
    sort: 10,
    enabled: true,
    isDefault: false,
    hoursMode: 'always',
    workDays: null,
    dayStart: null,
    dayEnd: null,
    timezone: null,
    warnBefore: Object.fromEntries(
      ['urgent', 'high', 'normal', 'low'].map((priority) => [
        priority,
        { firstResponse: null, nextResponse: null, resolution: 10 },
      ]),
    ),
    targets: Object.fromEntries(
      ['urgent', 'high', 'normal', 'low'].map((priority) => [
        priority,
        { firstResponse: null, nextResponse: null, resolution: 60 },
      ]),
    ),
  });
  expect(created.status).toBe(201);
  expect(created.body!.data.isDefault).toBe(true);
  expect(created.body!.data.warnBefore.urgent.resolution).toBe(10);
});

test('a warning comes before its own time limit, and only with one', async ({
  testApp,
}) => {
  const lead = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const service = (warn: {
    firstResponse: number | null;
    resolution: number | null;
  }) => ({
    name: 'Checked warnings',
    enabled: true,
    isDefault: false,
    hoursMode: 'always',
    warnBefore: Object.fromEntries(
      ['urgent', 'high', 'normal', 'low'].map((priority) => [
        priority,
        { nextResponse: null, ...warn },
      ]),
    ),
    targets: Object.fromEntries(
      ['urgent', 'high', 'normal', 'low'].map((priority) => [
        priority,
        { firstResponse: null, nextResponse: null, resolution: 60 },
      ]),
    ),
  });
  for (const warn of [
    { firstResponse: null, resolution: 60 },
    { firstResponse: 5, resolution: null },
  ]) {
    const refused = await send(lead, 'POST', '/services', service(warn));
    expect(refused.status).toBe(400);
    expect(JSON.stringify(refused.body)).toContain('WARN_NOT_BEFORE_TARGET');
  }
  const accepted = await send(
    lead,
    'POST',
    '/services',
    service({ firstResponse: null, resolution: null }),
  );
  expect(accepted.status).toBe(201);
});

test("a ticket warns by its service's latest warning but keeps the time limit it was created with", async ({
  testApp,
  connection,
}) => {
  const lead = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const grid = (cell: {
    firstResponse: number | null;
    resolution: number | null;
  }) =>
    Object.fromEntries(
      ['urgent', 'high', 'normal', 'low'].map((priority) => [
        priority,
        { nextResponse: null, ...cell },
      ]),
    );
  const input = {
    name: 'Warned',
    enabled: true,
    isDefault: true,
    hoursMode: 'always',
    targets: grid({ firstResponse: 60, resolution: 600 }),
  };
  const service = await send(lead, 'POST', '/services', {
    ...input,
    // Its first response warns 59 minutes before its hour; its resolution never does.
    warnBefore: grid({ firstResponse: 59, resolution: null }),
  });
  expect(service.status).toBe(201);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: 'Warned company',
      ownerId: lead.user.id,
    })
  ).body!.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: 'Warned contact',
      email: 'warned@example.test',
      companyId: company.id,
    })
  ).body!.data;
  const ticket = await send(lead, 'POST', '/tickets', {
    title: 'Warned ticket',
    companyId: company.id,
    contactId: contact.id,
    ownerId: lead.user.id,
  });
  expect(ticket.status).toBe(201);

  const read = async (id: string = ticket.body!.data.id) => {
    const row = await connection.query
      .selectFrom('tickets')
      .select(['slaPolicy', 'slaWarnAt', 'slaDueAt', 'updatedAt'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    const policy =
      typeof row.slaPolicy === 'string'
        ? JSON.parse(row.slaPolicy)
        : row.slaPolicy;
    return {
      warnBefore: policy.warnBefore,
      warnPercent: policy.warnPercent,
      firstResponse: policy.firstResponse,
      minutes: row.slaWarnAt
        ? (new Date(row.slaDueAt).getTime() -
            new Date(row.slaWarnAt).getTime()) /
          60_000
        : null,
      updatedAt: new Date(row.updatedAt).getTime(),
    };
  };
  const created = await read();
  expect(created).toMatchObject({
    warnBefore: { firstResponse: 59, nextResponse: null, resolution: null },
    firstResponse: 60,
    minutes: 59,
  });

  // The list tells when the warning starts and how much working time is left, for counting it down.
  const listed = (await send(lead, 'GET', '/tickets')).body!.data.find(
    (row: { id: string }) => row.id === ticket.body!.data.id,
  );
  expect(listed.sla.kind).toBe('firstResponse');
  expect(listed.sla.remainingMinutes).toBeGreaterThanOrEqual(59);
  expect(
    (Date.parse(listed.sla.dueAt) - Date.parse(listed.sla.warnAt)) / 60_000,
  ).toBe(59);

  // A finished ticket is history, and one from before warnings per target moves on to them.
  const done = await send(lead, 'POST', '/tickets', {
    title: 'Finished ticket',
    companyId: company.id,
    contactId: contact.id,
    ownerId: lead.user.id,
  });
  await connection.query
    .updateTable('tickets')
    .set({ status: 'done' })
    .where('id', '=', done.body!.data.id)
    .execute();
  const finished = await read(done.body!.data.id);
  const older = await send(lead, 'POST', '/tickets', {
    title: 'Older ticket',
    companyId: company.id,
    contactId: contact.id,
    ownerId: lead.user.id,
  });
  await connection.query
    .updateTable('tickets')
    .set({
      slaPolicy: JSON.stringify({
        hoursMode: 'always',
        warnPercent: 20,
        firstResponse: 60,
        nextResponse: null,
        resolution: 600,
      }),
    })
    .where('id', '=', older.body!.data.id)
    .execute();

  // The warning moves at once; the time limit does not, and the ticket itself has not changed.
  const save = async (
    version: number,
    warn: number | null,
  ): Promise<number> => {
    const changed = await send(
      lead,
      'PATCH',
      `/services/${service.body!.data.id}`,
      {
        ...input,
        version,
        targets: grid({ firstResponse: 120, resolution: 600 }),
        warnBefore: grid({ firstResponse: warn, resolution: null }),
      },
    );
    expect(changed.status).toBe(200);
    return changed.body!.data.version as number;
  };
  const next = await save(service.body!.data.version as number, 30);
  expect(await read()).toEqual({
    ...created,
    warnBefore: { firstResponse: 30, nextResponse: null, resolution: null },
    minutes: 30,
  });
  expect(await read(done.body!.data.id)).toEqual(finished);
  expect(await read(older.body!.data.id)).toMatchObject({
    warnBefore: { firstResponse: 30, nextResponse: null, resolution: null },
    firstResponse: 60,
    minutes: 30,
  });
  expect((await read(older.body!.data.id)).warnPercent).toBeUndefined();

  // Without a warning, the ticket no longer warns.
  await save(next, null);
  expect(await read()).toMatchObject({
    warnBefore: { firstResponse: null, nextResponse: null, resolution: null },
    firstResponse: 60,
    minutes: null,
  });
});

test('the catalog is ordered by dragging: a new service goes last, and a reorder moves all or none', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const people = [
    ['sorter', ['support-supervisor']],
    ['onlooker', ['support-agent']],
  ] as const;
  for (const [username, sets] of people)
    expect(
      (
        await send(admin, 'POST', '/users', {
          name: username,
          username,
          email: `${username}@example.test`,
          password: 'Support-test-123!',
          roleScopes: { app: sets },
        })
      ).status,
    ).toBe(201);
  // The file's tests share one installation, so these are people and services of their own.
  const lead = await signIn(testApp, {
    username: 'sorter',
    password: 'Support-test-123!',
  });
  const agent = await signIn(testApp, {
    username: 'onlooker',
    password: 'Support-test-123!',
  });

  const service = (name: string) => ({
    name,
    enabled: true,
    isDefault: false,
    hoursMode: 'always',
    warnBefore: Object.fromEntries(
      ['urgent', 'high', 'normal', 'low'].map((priority) => [
        priority,
        { firstResponse: null, nextResponse: null, resolution: 10 },
      ]),
    ),
    targets: Object.fromEntries(
      ['urgent', 'high', 'normal', 'low'].map((priority) => [
        priority,
        { firstResponse: null, nextResponse: null, resolution: 60 },
      ]),
    ),
  });
  // A service's name is at most twenty characters' width, a letter counting a half.
  for (const name of ['字'.repeat(21), 'x'.repeat(41)])
    expect((await send(lead, 'POST', '/services', service(name))).status).toBe(
      400,
    );
  // No `sort` is sent: each new service goes last.
  for (const name of ['Standard', 'Premium', 'Basic'])
    expect((await send(lead, 'POST', '/services', service(name))).status).toBe(
      201,
    );
  const listed = async () =>
    (await send(lead, 'GET', '/services')).body!.data as {
      id: string;
      name: string;
      version: number;
      sort: number;
    }[];
  const before = await listed();
  const names = before.map((row) => row.name);
  expect(names.slice(-3)).toEqual(['Standard', 'Premium', 'Basic']);

  // The last service to the top.
  const last = before.at(-1)!;
  const order = [last, ...before.slice(0, -1)].map(({ id, version }) => ({
    id,
    version,
  }));
  const reordered = ['Basic', ...names.slice(0, -1)];
  expect(
    (await send(agent, 'POST', '/services/reorder', { order })).status,
  ).toBe(403);
  const moved = await send(lead, 'POST', '/services/reorder', { order });
  expect(moved.status).toBe(200);
  expect(
    (moved.body!.data as { name: string }[]).map((row) => row.name),
  ).toEqual(reordered);
  expect((await listed()).map((row) => row.name)).toEqual(reordered);

  // The versions read before the move are stale now: nothing moves.
  const stale = await send(lead, 'POST', '/services/reorder', {
    order: before.map(({ id, version }) => ({ id, version })),
  });
  expect(stale.status).toBe(409);
  expect(stale.body!.error.reason).toBe('RECORD_CHANGED');
  // So does an order missing a service.
  const current = await listed();
  const partial = await send(lead, 'POST', '/services/reorder', {
    order: current.slice(1).map(({ id, version }) => ({ id, version })),
  });
  expect(partial.status).toBe(409);
  expect((await listed()).map((row) => row.name)).toEqual(reordered);
});
