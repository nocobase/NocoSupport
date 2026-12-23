import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { createSupportTestServer } from '../helpers/support-test-server.js';
import { NAVIGATION_COUNTS } from '../../server/support/navigation-counts.js';

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    // The example service catalog: tickets need a default service.
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Session = Awaited<ReturnType<typeof signIn>>;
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

async function person(
  testApp: Parameters<typeof signIn>[0],
  admin: Session,
  username: string,
  sets: string[],
): Promise<Session> {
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

/** Each count as its own list answers it, for whom it answers. */
async function listTotals(session: Session) {
  const totals: Record<string, number> = {};
  for (const [name, { path, query }] of Object.entries(NAVIGATION_COUNTS)) {
    const search = new URLSearchParams({ ...query, page: '1', pageSize: '1' });
    const answer = await send(session, 'GET', `/${path}?${search}`);
    if (answer.status === 200) totals[name] = answer.body.meta.total;
  }
  return totals;
}

test("the sidebar's counts are each list's own total, under that list's permissions, in one request", async ({
  testApp,
  request,
}) => {
  expect((await request('/supportNavigationCounts')).status).toBe(401);

  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, 'counter', ['support-agent']);
  const nobody = await person(testApp, admin, 'uncounted', []);
  const company = (
    await send(admin, 'POST', '/companies', {
      name: 'Ironbridge',
      ownerId: admin.user.id,
    })
  ).body.data;
  const contact = (
    await send(admin, 'POST', '/contacts', {
      name: 'Sarah Mitchell',
      companyId: company.id,
    })
  ).body.data;
  const ticket = (title: string, owner: Session | null) => ({
    title,
    description: 'The customer wrote in.',
    companyId: company.id,
    contactId: contact.id,
    ...(owner ? { ownerId: owner.user.id } : {}),
  });
  for (const title of ['Sign-in fails', 'Export is slow'])
    expect(
      (await send(agent, 'POST', '/tickets', ticket(title, agent))).status,
    ).toBe(201);
  // Nobody has replied to them yet: both are the agent's and wait for a reply.
  const unassigned = await send(
    admin,
    'POST',
    '/tickets',
    ticket('Nobody has it', null),
  );
  expect(unassigned.status).toBe(201);

  for (const session of [admin, agent, nobody]) {
    const counts = await send(session, 'GET', '/supportNavigationCounts');
    expect(counts.status).toBe(200);
    expect(counts.body.data).toEqual(await listTotals(session));
  }
  const mine = await send(agent, 'GET', '/supportNavigationCounts');
  expect(mine.body.data).toMatchObject({
    myTickets: 2,
    'tickets-awaitingReply': 3,
  });
  // Who may read no list has no count but of the approvals that wait on them, which anyone may be asked to decide.
  expect(
    (await send(nobody, 'GET', '/supportNavigationCounts')).body.data,
  ).toEqual({ approvals: 0 });

  // A list asked for its total alone reads no rows, and totals the same in any order.
  for (const sort of ['updatedAt', 'attention']) {
    const full = await send(agent, 'GET', `/tickets?view=mine&sort=${sort}`);
    const counted = await send(
      agent,
      'GET',
      `/tickets?view=mine&sort=${sort}&countOnly=true`,
    );
    expect(counted.status).toBe(200);
    expect(counted.body.data).toEqual([]);
    expect(counted.body.meta.total).toBe(full.body.meta.total);
    expect(full.body.data).toHaveLength(2);
  }

  // Only the counts asked for; a name it does not know is no count.
  expect(
    (
      await send(
        agent,
        'GET',
        '/supportNavigationCounts?names=myTickets,tickets-awaitingReply,unknown',
      )
    ).body.data,
  ).toEqual({ myTickets: 2, 'tickets-awaitingReply': 3 });
});
