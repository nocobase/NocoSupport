import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';

import { APPROVALS_RESOURCE } from '../../server/support/resources.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

// How many statements a read costs, so one that grows with the number of people is caught.

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Session = Awaited<ReturnType<typeof signIn>>;
type TestApp = Parameters<typeof signIn>[0];
type Body = Record<string, any>;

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
    body: (text ? JSON.parse(text) : undefined) as Body,
  };
}

let people = 0;

async function person(testApp: TestApp, admin: Session, sets: string[]) {
  const username = `counted${++people}`;
  const password = 'Support-test-123!';
  const created = await send(admin, 'POST', '/users', {
    name: username,
    username,
    email: `${username}@example.test`,
    password,
    roleScopes: { app: sets },
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { username, password });
}

const counted = new AsyncLocalStorage<true>();

/**
 * The statements `run` sends to the main connection. The server also polls for work of its own on timers (Mail every
 * second), which is told apart by not running in the context of `run`.
 */
async function statements(testApp: TestApp, run: () => Promise<unknown>) {
  const client = await testApp.application.container
    .resolve(databaseManagerToken)
    .connection()
    .client<{
      on(event: string, listener: (query: { sql: string }) => void): void;
      off(event: string, listener: (query: { sql: string }) => void): void;
    }>();
  const sent: string[] = [];
  const observe = (query: { sql: string }) => {
    if (counted.getStore()) sent.push(query.sql);
  };
  client.on('query', observe);
  try {
    await counted.run(true, run);
  } finally {
    client.off('query', observe);
  }
  return sent;
}

test('approver candidates cost the same statements however many colleagues there are', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, ['support-agent']);
  const nobody = await person(testApp, admin, []);
  const candidates = async () => {
    const answer = await send(agent, 'GET', '/approvalApprovers?limit=500');
    expect(answer.status).toBe(200);
    return (answer.body.data as Body[]).map((entry) => entry.id as string);
  };
  const counts: number[] = [];
  const deciders: string[] = [];
  for (const size of [2, 12]) {
    while (deciders.length < size)
      deciders.push(
        (
          await person(testApp, admin, [
            deciders.length % 2 ? 'support-agent' : 'support-supervisor',
          ])
        ).user.id,
      );
    // Once before counting, so what the first read caches is not counted.
    await candidates();
    let listed: string[] = [];
    counts.push(
      (
        await statements(testApp, async () => {
          listed = await candidates();
        })
      ).length,
    );
    // Whoever may decide approvals, never a colleague without that permission nor the caller.
    expect(listed).toEqual(expect.arrayContaining(deciders));
    expect(listed).toContain(admin.user.id);
    expect(listed).not.toContain(nobody.user.id);
    expect(listed).not.toContain(agent.user.id);
  }
  expect(counts[0]).toBeGreaterThan(0);
  expect(counts[1]).toBe(counts[0]);
  // A limit applies in the read itself.
  const first = await send(agent, 'GET', '/approvalApprovers?limit=3');
  expect(first.body.data).toHaveLength(3);
  expect((await send(nobody, 'GET', '/approvalApprovers')).status).toBe(403);

  // A permission set of the administrator's own that grants deciding makes its holder a candidate, and one given to
  // everyone signed in makes everyone a candidate, in the same number of statements.
  const sets =
    testApp.application.container.resolve(authorizationToken).permissionSets;
  await sets.create({
    key: 'counted-decider',
    grants: [
      {
        resource: { type: 'composite', id: APPROVALS_RESOURCE },
        actions: [{ action: 'decide' }],
      },
    ],
  });
  const holder = await person(testApp, admin, []);
  expect(await candidates()).not.toContain(holder.user.id);
  await sets.assign({
    subject: { type: 'user', id: holder.user.id },
    permissionSet: 'counted-decider',
  });
  expect(await candidates()).toContain(holder.user.id);
  await sets.assign({
    subject: { type: 'authenticated', id: '*' },
    permissionSet: 'counted-decider',
  });
  let everyone: string[] = [];
  expect(
    (
      await statements(testApp, async () => {
        everyone = await candidates();
      })
    ).length,
  ).toBeLessThanOrEqual(counts[0]);
  expect(everyone).toContain(nobody.user.id);
});
