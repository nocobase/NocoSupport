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
