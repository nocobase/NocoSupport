import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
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

  // Something on every other list, with rows beside it that its count leaves out.
  expect(
    (
      await send(agent, 'POST', '/tasks', {
        title: 'Call them back',
        description: null,
        ownerId: agent.user.id,
        dueAt: null,
      })
    ).status,
  ).toBe(201);
  const connection = testApp.application.container
    .resolve(databaseManagerToken)
    .connection();
  const now = new Date();
  await connection.repository('supportMailboxes').createOne({
    values: {
      id: 'mailbox-1',
      serviceUserId: 'service-1',
      accountId: 'account-1',
      identityId: 'identity-1',
      address: 'help@example.test',
      displayName: 'Help',
      enabled: false,
      priority: 'normal',
      tagIds: [],
      createdAt: now,
      updatedAt: now,
    },
  });
  for (const [index, state] of [
    'pending',
    'retry',
    'ignored',
    'processed',
  ].entries())
    await connection.repository('supportMailMessages').createOne({
      values: {
        id: `mail-${index}`,
        mailboxId: 'mailbox-1',
        dedupKey: `mail-${index}`,
        messageId: `mail-${index}`,
        state,
        snapshot: {
          message: {
            subject: 'Help',
            from: { address: 'sam@example.test' },
            receivedAt: now.toISOString(),
            attachments: [],
          },
        },
        createdAt: now,
      },
    });
  for (const state of ['pending', 'pending', 'pending', 'ignored'])
    await connection.repository('supportFormRequests').createOne({
      values: {
        id: randomUUID(),
        name: 'Sam',
        email: 'sam@example.test',
        title: 'Help',
        description: 'Please help.',
        state,
        createdAt: now,
      },
    });
  for (const status of ['open', 'resolved', 'resolved'])
    await connection.repository('supportKnowledgeGaps').createOne({
      values: {
        id: randomUUID(),
        ticketId: unassigned.body.data.id,
        runId: randomUUID(),
        question: 'How do I reset it?',
        status,
        createdAt: now,
      },
    });
  // Someone whose role reaches only the tickets they take part in, and no other list.
  expect(
    (
      await send(admin, 'POST', '/authorization/permissionSets', {
        key: 'own-tickets',
        title: 'Own tickets',
        grants: [
          {
            resource: { type: 'resource', id: 'support.tickets' },
            actions: [
              {
                action: 'view',
                policy: {
                  type: 'composite',
                  scopes: { tickets: 'support.ticketsInvolved' },
                },
              },
            ],
          },
        ],
      })
    ).status,
  ).toBe(201);
  const scoped = await person(testApp, admin, 'scoped', ['own-tickets']);
  expect(await listTotals(admin)).toMatchObject({
    pendingMail: 2,
    formRequests: 3,
    knowledgeGaps: 1,
    'tickets-unassigned': 1,
  });
  expect((await send(scoped, 'GET', '/supportNavigationCounts')).body.data)
    // The unassigned ticket is out of their reach, and is not counted.
    .toEqual({
      myTickets: 0,
      'tickets-unassigned': 0,
      'tickets-awaitingReply': 0,
      'tickets-breached': 0,
      'tickets-warning': 0,
      approvals: 0,
    });

  for (const session of [admin, agent, scoped, nobody]) {
    const counts = await send(session, 'GET', '/supportNavigationCounts');
    expect(counts.status).toBe(200);
    expect(counts.body.data).toEqual(await listTotals(session));
  }
  const mine = await send(agent, 'GET', '/supportNavigationCounts');
  expect(mine.body.data).toMatchObject({
    myTickets: 2,
    'tickets-awaitingReply': 3,
    tasks: 1,
  });
  // Who may read no list has no count but of the approvals that wait on them, which anyone may be asked to decide.
  expect(
    (await send(nobody, 'GET', '/supportNavigationCounts')).body.data,
  ).toEqual({ approvals: 0 });

  // One request reads the session and the caller's grants once, not once for each count (PM-3727).
  const client = await connection.client<{
    on(event: string, listener: (query: { sql: string }) => void): void;
    off(event: string, listener: (query: { sql: string }) => void): void;
  }>();
  const statements: string[] = [];
  const observe = (query: { sql: string }) => {
    statements.push(query.sql);
  };
  client.on('query', observe);
  try {
    await send(agent, 'GET', '/supportNavigationCounts');
  } finally {
    client.off('query', observe);
  }
  const reading = (table: string) =>
    statements.filter((sql) =>
      new RegExp(`from [\`"]${table}[\`"]`, 'iu').test(sql),
    ).length;
  expect(reading('session')).toBe(1);
  expect(reading('authorization_permission_sets')).toBe(1);
  const counting = statements.filter((sql) => /count\(\*\)/iu.test(sql));
  expect(counting).toHaveLength(10);
  // 89 when each count was its list's own request inside the server.
  expect(statements.length).toBeLessThan(35);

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
