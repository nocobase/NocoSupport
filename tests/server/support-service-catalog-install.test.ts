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
    warnPercent: 20,
    targets: Object.fromEntries(
      ['urgent', 'high', 'normal', 'low'].map((priority) => [
        priority,
        { firstResponse: null, nextResponse: null, resolution: 60 },
      ]),
    ),
  });
  expect(created.status).toBe(201);
  expect(created.body!.data.isDefault).toBe(true);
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
    warnPercent: 20,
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
