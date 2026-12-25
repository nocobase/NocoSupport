import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { describe, expect, vi } from 'vitest';
import { userAdministrationServiceToken } from '@nocobase/app-plugin-authentication';

import { defaultSupportApiLimits } from '../../server/config/support-api.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    // The example service catalog: tickets need a default service.
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type TestApp = Parameters<typeof signIn>[0];
type Session = Awaited<ReturnType<typeof signIn>>;
type Body = Record<string, any>;

const operationKey = () => `${Date.now()}.${randomUUID()}`;

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
  key: string = operationKey(),
) {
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

/** Staff, a company with two contacts and another company, one application for the whole file. */
async function world(testApp: TestApp) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `lead${n}`, ['support-supervisor']);
  const agent = await person(testApp, admin, `agent${n}`, ['support-agent']);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `客户${n}`,
      ownerId: lead.user.id,
    })
  ).body.data;
  const other = (
    await send(lead, 'POST', '/companies', {
      name: `别家${n}`,
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = async (companyId: string, name: string, email?: string) =>
    (
      await send(lead, 'POST', '/contacts', {
        name,
        companyId,
        ...(email ? { email } : {}),
      })
    ).body.data;
  return {
    admin,
    lead,
    agent,
    company,
    other,
    alice: await contact(company.id, `Alice${n}`, `alice${n}@customer.test`),
    bob: await contact(company.id, `Bob${n}`, `bob${n}@customer.test`),
    carol: await contact(other.id, `Carol${n}`, `carol${n}@other.test`),
    nomail: await contact(company.id, `NoMail${n}`),
  };
}

/** Turns portal access on and signs the contact in with the password it answered. */
async function admit(testApp: TestApp, lead: Session, contact: Body) {
  const turned = await send(lead, 'PATCH', `/contacts/${contact.id}`, {
    version: contact.version,
    portalAccess: true,
  });
  expect(turned.status).toBe(200);
  const password = turned.body.data.portal.initialPassword as string;
  const session = await signIn(testApp, { email: contact.email, password });
  return { session, password, contact: turned.body.data as Body };
}

const limited = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    supportApi: {
      ...defaultSupportApiLimits,
      writesPerMinute: 2,
      readsPerMinute: 2,
    },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

describe('limits by the minute', () => {
  const test = limited;
  test('a customer writes so often a minute, whatever they write, and an address searches the help center so often', async ({
    testApp,
    request,
  }) => {
    const w = await world(testApp);
    const settings = '/supportSettings/helpCenter';
    const current = await send(w.lead, 'GET', settings);
    expect(
      (
        await send(w.lead, 'PUT', settings, {
          version: current.body.data.version,
          values: { ...current.body.data.values, enabled: true },
        })
      ).status,
    ).toBe(200);
    const { session } = await admit(testApp, w.lead, w.alice);
    const { session: other } = await admit(testApp, w.lead, w.bob);
    // A quarter of the way into a minute: the window does not turn during the test.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Math.floor(Date.now() / 60_000) * 60_000 + 15_000);
    try {
      const submit = (by: Session, title: string) =>
        send(by, 'POST', '/portal/tickets', { title, description: 'Details' });
      const first = await submit(session, 'First');
      expect(first.status).toBe(201);
      const messages = `/portal/tickets/${first.body.data.id}/messages`;
      expect(
        (await send(session, 'POST', messages, { content: 'More' })).status,
      ).toBe(201);
      for (const refused of [
        await send(session, 'POST', messages, { content: 'And more' }),
        await submit(session, 'Second'),
        await send(
          session,
          'POST',
          `/portal/tickets/${first.body.data.id}/resolve`,
        ),
      ]) {
        expect(refused.status).toBe(429);
        expect(refused.body.error.reason).toBe('RATE_LIMITED');
      }
      // Counted by person, and reading goes on.
      expect((await submit(other, 'Mine')).status).toBe(201);
      expect((await send(session, 'GET', '/portal/tickets')).status).toBe(200);

      for (const status of [200, 200, 429])
        expect((await request('/publicHelp?q=export')).status).toBe(status);
      // Browsing is not searching.
      expect((await request('/publicHelp')).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });
});

test('declares every route, asks for a session, and nobody can register', async ({
  app,
  request,
  connection,
}) => {
  // Self-registration is off: accounts are made by administrators and, for customers, by staff on contacts.
  const signUp = await request('/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify({
      name: 'Walk-in',
      email: 'walk-in@example.test',
      password: 'Walk-in-test-123!',
    }),
  });
  expect(signUp.status).toBeGreaterThanOrEqual(400);
  expect(
    await connection.query
      .selectFrom('user')
      .select('id')
      .where('email', '=', 'walk-in@example.test')
      .executeTakeFirst(),
  ).toBeUndefined();
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const path of [
    '/portal/session',
    '/portal/me',
    '/portal/tickets',
    '/portal/tickets/x',
    '/portal/tickets/x/messages',
  ])
    expect({ path, status: (await request(path)).status }).toEqual({
      path,
      status: 401,
    });
});

test('turning access on issues an account with a password shown once; customers never reach staff data', async ({
  testApp,
  connection,
}) => {
  const { admin, lead, agent, alice, bob, nomail } = await world(testApp);

  // Staff are told they are not customers, and the portal refuses them.
  expect((await send(lead, 'GET', '/portal/session')).body.data).toEqual({
    portal: false,
  });
  expect((await send(lead, 'GET', '/portal/me')).body.error.reason).toBe(
    'PORTAL_ACCESS_DENIED',
  );
  expect((await send(agent, 'GET', '/portal/tickets')).status).toBe(403);

  const { session, password, contact } = await admit(testApp, lead, alice);
  expect(password).toMatch(/^[A-HJ-NP-Za-km-z2-9]{16}$/);
  expect(contact.portal).toMatchObject({
    enabled: true,
    userId: expect.any(String),
  });
  const read = await send(lead, 'GET', `/contacts/${alice.id}`);
  expect(read.body.data.portal).toEqual({
    enabled: true,
    userId: contact.portal.userId,
    lastSignInAt: expect.any(String),
  });
  expect(JSON.stringify(read.body)).not.toContain(password);
  // The contacts list says who can sign in, and when they last did; a contact without access says neither.
  const listed = (
    await send(lead, 'GET', `/contacts?companyId=${alice.companyId}`)
  ).body.data as Body[];
  expect(listed.find((row) => row.id === alice.id)).toMatchObject({
    portalAccess: true,
    portal: { enabled: true, lastSignInAt: read.body.data.portal.lastSignInAt },
  });
  expect(listed.find((row) => row.id === bob.id)).toMatchObject({
    portalAccess: false,
    portal: { enabled: false, lastSignInAt: null },
  });
  // The company says how many of its contacts can sign in.
  expect(
    (await send(lead, 'GET', `/companies/${alice.companyId}`)).body.data
      .portalContactCount,
  ).toBe(1);

  expect((await send(session, 'GET', '/portal/session')).body.data).toEqual({
    portal: true,
  });
  expect((await send(session, 'GET', '/portal/me')).body.data).toMatchObject({
    contact: { id: alice.id, name: alice.name, email: alice.email },
    company: { shareTickets: false },
  });
  // A portal session reaches no staff data: every business, settings and administration endpoint refuses it.
  for (const path of [
    '/tickets',
    '/tickets/x',
    '/ticketOptions',
    '/taskTicketOptions',
    '/companies',
    `/companies/${alice.companyId}`,
    '/contacts',
    `/contacts/${alice.id}`,
    '/tasks',
    '/taskOptions',
    '/supportAssignees',
    '/tags',
    '/services',
    '/workflows',
    '/workflows/tickets/executions',
    '/lifecycles/tickets/lifecycle',
    '/users',
  ])
    expect({ path, status: (await send(session, 'GET', path)).status }).toEqual(
      {
        path,
        status: 403,
      },
    );
  expect(
    (
      await send(session, 'POST', '/tickets', {
        title: 'x',
        companyId: alice.companyId,
        contactId: alice.id,
      })
    ).status,
  ).toBe(403);
  // No role, no permission set: the account is a customer only.
  const assignments = await connection.query
    .selectFrom('authorizationPermissionSetAssignments')
    .select('permissionSetKey')
    .where('subjectId', '=', contact.portal.userId)
    .execute();
  expect(assignments).toEqual([]);
  // User management may not give it roles either.
  const roled = await send(admin, 'PATCH', `/users/${contact.portal.userId}`, {
    roleScopes: { app: ['support-agent'] },
  });
  expect(roled.status).toBe(400);
  expect(roled.body.error.reason).toBe('CUSTOMER_ACCOUNT_NO_ROLES');

  // User management lists the account apart from staff: it reads as a customer, the customer filter finds it and the
  // staff filter leaves it out; nobody can mark another account a customer there.
  const customerId = contact.portal.userId;
  const account = await send(admin, 'GET', `/users/${customerId}`);
  expect(account.body.data.roleScopes.customerPortal).toEqual(['customer']);
  const customers = await send(
    admin,
    'GET',
    '/users?roleScope=customerPortal&role=customer&pageSize=100',
  );
  expect(customers.body.data.map((user: Body) => user.id)).toContain(
    customerId,
  );
  const staff = await send(
    admin,
    'GET',
    '/users?roleScope=customerPortal&role=staff&pageSize=100',
  );
  const staffIds = staff.body.data.map((user: Body) => user.id);
  expect(staffIds).not.toContain(customerId);
  expect(staffIds).toContain(lead.user.id);
  // The customer tab reads each account's contact and company by the account.
  const owners = await send(
    lead,
    'GET',
    `/contacts?userIds=${customerId},${lead.user.id}`,
  );
  expect(owners.body.data).toHaveLength(1);
  expect(owners.body.data[0]).toMatchObject({
    id: contact.id,
    company: { id: alice.companyId },
    portal: { userId: customerId },
  });
  const marked = await send(admin, 'PATCH', `/users/${lead.user.id}`, {
    roleScopes: { customerPortal: ['customer'] },
  });
  expect(marked.status).toBe(400);

  // A customer account is never a colleague.
  const people = await send(
    lead,
    'GET',
    `/supportAssignees?q=${encodeURIComponent(alice.name)}`,
  );
  expect(people.body.data).toEqual([]);
  const ticket = (
    await send(lead, 'POST', '/tickets', {
      title: '工单',
      companyId: alice.companyId,
      contactId: alice.id,
    })
  ).body.data;
  expect(
    (
      await send(lead, 'PATCH', `/tickets/${ticket.id}`, {
        version: ticket.version,
        ownerId: contact.portal.userId,
      })
    ).body.error.reason,
  ).toBe('OWNER_INVALID');
  expect(
    (
      await send(lead, 'PATCH', `/tickets/${ticket.id}`, {
        version: ticket.version,
        participantIds: [contact.portal.userId],
      })
    ).body.error.reason,
  ).toBe('PARTICIPANT_INVALID');
  expect(
    (
      await send(lead, 'POST', '/tasks', {
        title: '任务',
        ownerId: contact.portal.userId,
      })
    ).body.error.reason,
  ).toBe('OWNER_INVALID');

  // Refusals when access cannot be turned on.
  expect(
    (
      await send(lead, 'PATCH', `/contacts/${nomail.id}`, {
        version: nomail.version,
        portalAccess: true,
      })
    ).body.error.reason,
  ).toBe('PORTAL_EMAIL_REQUIRED');
  const leftCompany = (
    await send(lead, 'PATCH', `/contacts/${bob.id}`, {
      version: bob.version,
      employed: false,
    })
  ).body.data;
  expect(
    (
      await send(lead, 'PATCH', `/contacts/${bob.id}`, {
        version: leftCompany.version,
        portalAccess: true,
      })
    ).body.error.reason,
  ).toBe('CONTACT_NOT_EMPLOYED');
  const colleagueEmail = (
    await send(lead, 'PATCH', `/contacts/${bob.id}`, {
      version: leftCompany.version,
      employed: true,
      email: agent.user.email,
    })
  ).body.data;
  const taken = await send(lead, 'PATCH', `/contacts/${bob.id}`, {
    version: colleagueEmail.version,
    portalAccess: true,
  });
  expect(taken.status).toBe(409);
  expect(taken.body.error.reason).toBe('PORTAL_EMAIL_TAKEN');
  // Nothing was written: the contact is still off.
  expect(
    (await send(lead, 'GET', `/contacts/${bob.id}`)).body.data.portal.enabled,
  ).toBe(false);

  // An email change follows to the account, and must be free.
  expect(
    (
      await send(lead, 'PATCH', `/contacts/${alice.id}`, {
        version: contact.version,
        email: lead.user.email,
      })
    ).body.error.reason,
  ).toBe('PORTAL_EMAIL_TAKEN');
  const moved = await send(lead, 'PATCH', `/contacts/${alice.id}`, {
    version: contact.version,
    email: `new-${alice.email}`,
  });
  expect(moved.status).toBe(200);
  expect(moved.body.data.portal.initialPassword).toBeUndefined();
  await signIn(testApp, { email: `new-${alice.email}`, password });
});

test('turning access off, resetting the password and leaving the company end the sessions', async ({
  testApp,
}) => {
  const { lead, company, alice, bob } = await world(testApp);
  const first = await admit(testApp, lead, alice);

  const off = await send(lead, 'PATCH', `/contacts/${alice.id}`, {
    version: first.contact.version,
    portalAccess: false,
  });
  expect(off.body.data.portal).toEqual({
    enabled: false,
    userId: first.contact.portal.userId,
    lastSignInAt: null,
  });
  expect((await send(first.session, 'GET', '/portal/me')).status).toBe(401);
  await expect(
    signIn(testApp, { email: alice.email, password: first.password }),
  ).rejects.toThrow();
  expect(
    (await send(lead, 'POST', `/contacts/${alice.id}/portalPassword`)).body
      .error.reason,
  ).toBe('PORTAL_ACCESS_OFF');

  // On again: the same account, a new password.
  const again = await admit(testApp, lead, off.body.data);
  expect(again.contact.portal.userId).toBe(first.contact.portal.userId);
  expect(again.password).not.toBe(first.password);

  const reset = await send(
    lead,
    'POST',
    `/contacts/${alice.id}/portalPassword`,
  );
  expect(reset.status).toBe(200);
  expect((await send(again.session, 'GET', '/portal/me')).status).toBe(401);
  const third = await signIn(testApp, {
    email: alice.email,
    password: reset.body.data.password as string,
  });
  expect((await send(third, 'GET', '/portal/me')).status).toBe(200);

  // No longer employed: access goes off with the sessions.
  const current = (await send(lead, 'GET', `/contacts/${alice.id}`)).body.data;
  const left = await send(lead, 'PATCH', `/contacts/${alice.id}`, {
    version: current.version,
    employed: false,
  });
  expect(left.body.data).toMatchObject({
    portalAccess: false,
    portal: { enabled: false },
  });
  expect((await send(third, 'GET', '/portal/me')).status).toBe(401);

  // An inactive company: all its contacts lose access.
  const bobIn = await admit(testApp, lead, bob);
  const latest = (await send(lead, 'GET', `/companies/${company.id}`)).body
    .data;
  expect(
    (
      await send(lead, 'PATCH', `/companies/${company.id}`, {
        version: latest.version,
        status: 'inactive',
      })
    ).status,
  ).toBe(200);
  expect((await send(bobIn.session, 'GET', '/portal/me')).status).toBe(401);
  expect(
    (await send(lead, 'GET', `/contacts/${bob.id}`)).body.data.portal.enabled,
  ).toBe(false);
});

test('turning the portal off refuses every customer until it is on again, and keeps what they have', async ({
  testApp,
}) => {
  const { lead, agent, alice } = await world(testApp);
  const { session } = await admit(testApp, lead, alice);
  const input = { title: '门户关闭前的工单', description: '问题' };
  const submitted = await send(session, 'POST', '/portal/tickets', input);
  expect(submitted.status).toBe(201);

  const setting = await send(lead, 'GET', '/supportSettings/portal');
  expect(setting.body.data.values).toEqual({ enabled: true });
  // Not for colleagues without workflow management, nor for customers.
  const off = {
    version: setting.body.data.version,
    values: { enabled: false },
  };
  expect(
    (await send(agent, 'PUT', '/supportSettings/portal', off)).status,
  ).toBe(403);
  expect(
    (await send(session, 'PUT', '/supportSettings/portal', off)).status,
  ).toBe(403);

  const closed = await send(lead, 'PUT', '/supportSettings/portal', off);
  expect(closed.status).toBe(200);
  for (const path of ['/portal/me', '/portal/tickets']) {
    const refused = await send(session, 'GET', path);
    expect(refused.status).toBe(403);
    expect(refused.body.error.reason).toBe('PORTAL_CLOSED');
  }
  const write = await send(session, 'POST', '/portal/tickets', input);
  expect(write.status).toBe(403);
  expect(write.body.error.reason).toBe('PORTAL_CLOSED');
  // Still a customer, so the application sends them to the page that says it is closed.
  expect((await send(session, 'GET', '/portal/session')).body.data.portal).toBe(
    true,
  );

  const opened = await send(lead, 'PUT', '/supportSettings/portal', {
    version: closed.body.data.version,
    values: { enabled: true },
  });
  expect(opened.status).toBe(200);
  const list = await send(session, 'GET', '/portal/tickets');
  expect(list.status).toBe(200);
  expect(list.body.data.map((row: Body) => row.id)).toContain(
    submitted.body.data.id,
  );
});

test('a ticket merged into another says where it went and takes no message, which goes on in that one', async ({
  testApp,
}) => {
  const { admin, lead, company, alice } = await world(testApp);
  const { session: customer } = await admit(testApp, lead, alice);
  const submit = async (title: string) =>
    (
      await send(customer, 'POST', '/portal/tickets', {
        title,
        description: '每天早上的提醒邮件发了两封。',
      })
    ).body.data as { id: string; number: number };
  const first = await submit('提醒邮件重复');
  const again = await submit('提醒邮件又重复了');
  expect(
    (
      await send(admin, 'POST', `/tickets/${again.id}/merge`, {
        targetId: first.id,
      })
    ).status,
  ).toBe(200);
  const merged = (await send(customer, 'GET', `/portal/tickets/${again.id}`))
    .body.data;
  expect(merged).toMatchObject({
    mergedInto: { id: first.id, number: first.number, visible: true },
    canReply: false,
    reopensOnReply: false,
  });
  // Merged into one the customer cannot open here (staff entered it): named, and said not to be openable.
  const internal = (
    await send(admin, 'POST', '/tickets', {
      title: '内部跟进',
      companyId: company.id,
      contactId: alice.id,
    })
  ).body.data as { id: string; number: number };
  const third = await submit('提醒邮件第三次重复');
  expect(
    (
      await send(admin, 'POST', `/tickets/${third.id}/merge`, {
        targetId: internal.id,
      })
    ).status,
  ).toBe(200);
  expect(
    (await send(customer, 'GET', `/portal/tickets/${third.id}`)).body.data
      .mergedInto,
  ).toEqual({ id: internal.id, number: internal.number, visible: false });
  // Writing there is refused, and does not reopen it; the ticket it went into still takes messages.
  expect(
    (
      await send(customer, 'POST', `/portal/tickets/${again.id}/messages`, {
        content: '还在重复。',
      })
    ).status,
  ).toBeGreaterThanOrEqual(400);
  expect(
    (
      await send(customer, 'POST', `/portal/tickets/${first.id}/messages`, {
        content: '还在重复。',
      })
    ).status,
  ).toBeLessThan(300);
});

test('a deleted contact’s account stays a customer account, disabled', async ({
  testApp,
}) => {
  const { admin, lead, bob } = await world(testApp);
  const { contact } = await admit(testApp, lead, bob);
  const accountId = contact.portal.userId as string;

  expect((await send(lead, 'DELETE', `/contacts/${bob.id}`)).status).toBe(204);

  // The account is disabled, not deleted, and still listed with the customers, not the staff.
  const account = await send(admin, 'GET', `/users/${accountId}`);
  expect(account.body.data.disabledAt).toEqual(expect.any(String));
  expect(account.body.data.roleScopes.customerPortal).toEqual(['customer']);
  const ids = async (role: string) =>
    (
      await send(
        admin,
        'GET',
        `/users?roleScope=customerPortal&role=${role}&pageSize=100`,
      )
    ).body.data.map((user: Body) => user.id);
  expect(await ids('customer')).toContain(accountId);
  expect(await ids('staff')).not.toContain(accountId);
  // Nor can it be given a colleague's roles now that no contact holds it.
  const roled = await send(admin, 'PATCH', `/users/${accountId}`, {
    roleScopes: { app: ['support-agent'] },
  });
  expect(roled.body.error.reason).toBe('CUSTOMER_ACCOUNT_NO_ROLES');
});

test('the list holds every status by default, and can keep each status together, what waits for the customer first', async ({
  testApp,
}) => {
  const { lead, alice } = await world(testApp);
  const { session: customer } = await admit(testApp, lead, alice);
  const submit = async (title: string) =>
    (
      await send(
        customer,
        'POST',
        '/portal/tickets',
        { title, description: '看看' },
        operationKey(),
      )
    ).body.data;
  const ended = await submit('已解决的');
  const inProgress = await submit('处理中的');
  const waiting = await submit('等客户的');
  await send(lead, 'POST', `/tickets/${waiting.id}/entries`, {
    type: 'reply',
    content: '请确认。',
    then: { transition: 'pause' },
  });
  await send(customer, 'POST', `/portal/tickets/${ended.id}/resolve`);

  const list = (await send(customer, 'GET', '/portal/tickets')).body;
  expect(list.meta.total).toBe(3);
  expect(
    (await send(customer, 'GET', '/portal/tickets?status=open')).body.meta
      .total,
  ).toBe(2);
  const pageOf = async (page: number) => {
    const { body } = await send(
      customer,
      'GET',
      `/portal/tickets?group=status&pageSize=1&page=${page}`,
    );
    expect(body.meta.total).toBe(3);
    return body.data.map((ticket: Body) => ticket.id);
  };
  expect(await pageOf(1)).toEqual([waiting.id]);
  expect(await pageOf(2)).toEqual([inProgress.id]);
  expect(await pageOf(3)).toEqual([ended.id]);
  expect(await pageOf(4)).toEqual([]);
});

test('what has ended stands last, resolved and closed mixed by the order asked for', async ({
  testApp,
}) => {
  const { lead, alice } = await world(testApp);
  const { session: customer } = await admit(testApp, lead, alice);
  const submit = async (title: string) =>
    (
      await send(
        customer,
        'POST',
        '/portal/tickets',
        { title, description: '看看' },
        operationKey(),
      )
    ).body.data;
  const firstResolved = await submit('first resolved');
  const closed = await submit('closed');
  const lastResolved = await submit('last resolved');
  const underWay = await submit('under way');
  for (const ticket of [firstResolved, closed, lastResolved])
    await send(customer, 'POST', `/portal/tickets/${ticket.id}/resolve`);
  const done = (await send(lead, 'GET', `/tickets/${closed.id}`)).body.data;
  expect(
    (
      await send(lead, 'POST', `/lifecycles/tickets/${closed.id}/fire`, {
        transition: 'changeDoneSubstatus',
        input: { substatusId: 'substatus-closed' },
        requestId: randomUUID(),
        expectVersion: done.version,
      })
    ).status,
  ).toBe(200);

  const { body } = await send(
    customer,
    'GET',
    '/portal/tickets?group=status&sort=createdAt&order=desc',
  );
  expect(body.data.map((ticket: Body) => ticket.id)).toEqual([
    underWay.id,
    lastResolved.id,
    closed.id,
    firstResolved.id,
  ]);
  expect(body.data.map((ticket: Body) => ticket.customerStatus)).toEqual([
    'inProgress',
    'resolved',
    'closed',
    'resolved',
  ]);
});

test('a customer submits, follows and resolves their tickets, and sees only the conversation', async ({
  testApp,
  connection,
}) => {
  const { lead, company, alice, bob, carol } = await world(testApp);
  const { session: customer } = await admit(testApp, lead, alice);

  const key = operationKey();
  const input = { title: '无法导出报表', description: '点导出没有反应。' };
  const created = await send(customer, 'POST', '/portal/tickets', input, key);
  expect(created.status).toBe(201);
  const ticket = created.body.data;
  expect(ticket).toMatchObject({
    title: '无法导出报表',
    description: '点导出没有反应。',
    customerStatus: 'inProgress',
    contact: { name: alice.name },
    fromMe: true,
    canReply: true,
    canResolve: true,
    reopenWithinDays: 7,
    reopensUntil: null,
  });
  expect(Object.keys(ticket).sort()).toEqual(
    [
      'canReply',
      'canResolve',
      'reopensOnReply',
      'reopenWithinDays',
      'reopensUntil',
      'closedReason',
      'contact',
      'createdAt',
      'customerStatus',
      'description',
      'descriptionFiles',
      'fromMe',
      'id',
      'lastActivityAt',
      'mergedInto',
      'number',
      'title',
    ].sort(),
  );
  expect(ticket.mergedInto).toBeNull();
  // A ticket staff entered by hand stays internal.
  const manual = (
    await send(lead, 'POST', '/tickets', {
      title: '内部登记',
      companyId: company.id,
      contactId: alice.id,
    })
  ).body.data;
  expect(
    (await send(customer, 'GET', `/portal/tickets/${manual.id}`)).status,
  ).toBe(404);
  expect(
    (await send(lead, 'GET', `/tickets/${manual.id}`)).body.data,
  ).toMatchObject({ portalVisible: false, portalAudience: null });
  expect(
    (await send(customer, 'GET', '/portal/tickets?status=all')).body.data.map(
      (t: Body) => t.id,
    ),
  ).toEqual([ticket.id]);
  expect(
    (await send(customer, 'POST', '/portal/tickets', input, key)).body.data.id,
  ).toBe(ticket.id);

  // Staff see a portal ticket written by the customer.
  const staffView = (await send(lead, 'GET', `/tickets/${ticket.id}`)).body
    .data;
  expect(staffView).toMatchObject({
    source: 'portal',
    ownerId: null,
    contact: { id: alice.id },
  });
  const created1 = (await send(lead, 'GET', `/tickets/${ticket.id}/entries`))
    .body.data[0];
  expect(created1).toMatchObject({
    action: 'created',
    actorType: 'customer',
    actor: { id: alice.id, name: alice.name },
  });

  // An internal note and a reply that waits for the customer.
  await send(lead, 'POST', `/tickets/${ticket.id}/entries`, {
    type: 'note',
    content: '内部：怀疑是浏览器缓存',
  });
  await send(lead, 'POST', `/tickets/${ticket.id}/entries`, {
    type: 'reply',
    content: '请清除缓存后再试。',
    then: { transition: 'pause' },
  });
  const waiting = await send(customer, 'GET', `/portal/tickets/${ticket.id}`);
  expect(waiting.body.data.customerStatus).toBe('waitingForYou');
  const [row] = (await send(customer, 'GET', '/portal/tickets')).body.data;
  expect(Object.keys(row).sort()).toEqual(
    [
      'contact',
      'createdAt',
      'customerStatus',
      'fromMe',
      'id',
      'lastActivityAt',
      'lastSupportReplyAt',
      'unread',
      'preview',
      'number',
      'title',
    ].sort(),
  );
  expect(row.lastSupportReplyAt).not.toBeNull();
  // The internal note did not move what the customer sees; the reply did.
  expect(row.lastActivityAt).toBe(row.lastSupportReplyAt);
  const conversation = await send(
    customer,
    'GET',
    `/portal/tickets/${ticket.id}/messages`,
  );
  expect(conversation.body.data).toEqual([
    {
      id: expect.any(String),
      at: expect.any(String),
      kind: 'support',
      author: { name: lead.user.name },
      byAgent: false,
      fromMe: false,
      content: '请清除缓存后再试。',
      files: [],
    },
  ]);
  expect(JSON.stringify(conversation.body)).not.toContain('内部');

  // The customer's reply resumes the ticket.
  const replied = await send(
    customer,
    'POST',
    `/portal/tickets/${ticket.id}/messages`,
    { content: '清了，还是不行。' },
  );
  expect(replied.status).toBe(201);
  expect(replied.body.data).toMatchObject({
    message: { kind: 'customer', author: { name: alice.name }, fromMe: true },
    ticket: { customerStatus: 'inProgress' },
  });
  expect(
    (await send(lead, 'GET', `/tickets/${ticket.id}`)).body.data.status,
  ).toBe('open');
  expect(
    (await send(lead, 'GET', `/tickets/${ticket.id}`)).body.data,
  ).toMatchObject({ portalVisible: true, portalAudience: 'contact' });

  // The customer confirms it is solved; a later message reopens it, within the reopen period.
  const resolved = await send(
    customer,
    'POST',
    `/portal/tickets/${ticket.id}/resolve`,
  );
  expect(resolved.body.data).toMatchObject({
    customerStatus: 'resolved',
    canResolve: false,
    canReply: true,
    reopensOnReply: true,
  });
  // What the customer is told beforehand is the period the ticket was created with: a change of the setting reaches
  // new tickets only.
  const period = await send(
    lead,
    'PUT',
    '/workflows/tickets/parameters/reopening',
    {
      revision: 0,
      requestId: randomUUID(),
      values: { reopenWithinDays: 14 },
    },
  );
  expect(period.status).toBe(200);
  const told = (await send(customer, 'GET', `/portal/tickets/${ticket.id}`))
    .body.data;
  expect(told.reopenWithinDays).toBe(7);
  const left = Date.parse(told.reopensUntil) - Date.now();
  expect(left).toBeGreaterThan(6 * 86_400_000);
  expect(left).toBeLessThanOrEqual(7 * 86_400_000);
  expect(
    (await send(customer, 'POST', `/portal/tickets/${ticket.id}/resolve`)).body
      .error.reason,
  ).toBe('STATE_CHANGED');
  const reopened = await send(
    customer,
    'POST',
    `/portal/tickets/${ticket.id}/messages`,
    { content: 'It is back.' },
  );
  expect(reopened.body.data.ticket).toMatchObject({
    customerStatus: 'inProgress',
    canResolve: true,
    reopensOnReply: false,
  });
  const staffAfter = (await send(lead, 'GET', `/tickets/${ticket.id}`)).body
    .data;
  expect(staffAfter.status).toBe('open');
  // Resolved again, and past the period it was created with, though within the one set now: it takes no more messages.
  await send(customer, 'POST', `/portal/tickets/${ticket.id}/resolve`);
  await connection.query
    .updateTable('tickets')
    .set({ completedAt: new Date(Date.now() - 10 * 86_400_000) })
    .where('id', '=', ticket.id)
    .execute();
  expect(
    (await send(customer, 'GET', `/portal/tickets/${ticket.id}`)).body.data,
  ).toMatchObject({
    customerStatus: 'resolved',
    reopensOnReply: false,
    canReply: false,
  });
  const tooLate = await send(
    customer,
    'POST',
    `/portal/tickets/${ticket.id}/messages`,
    { content: '谢谢！' },
  );
  expect(tooLate.status).toBe(409);
  expect(tooLate.body.error.reason).toBe('STATE_CHANGED');
  expect(
    (await send(lead, 'GET', `/tickets/${ticket.id}`)).body.data.status,
  ).toBe('done');
  // The refused message is not in the conversation.
  const afterResolve = await send(
    customer,
    'GET',
    `/portal/tickets/${ticket.id}/messages`,
  );
  expect(afterResolve.body.data.at(-1)).toMatchObject({
    kind: 'customer',
    fromMe: true,
    content: 'It is back.',
  });
  const staffEntries = (
    await send(lead, 'GET', `/tickets/${ticket.id}/entries`)
  ).body.data as Body[];
  expect(
    staffEntries.find(
      (entry) =>
        entry.action === 'statusChanged' &&
        entry.changes.some((c: Body) => c.to === 'done'),
    ),
  ).toMatchObject({ actorType: 'customer', actor: { id: alice.id } });

  // Another contact of the company sees it only when the company shares tickets.
  const { session: colleague } = await admit(testApp, lead, bob);
  for (const path of [
    `/portal/tickets/${ticket.id}`,
    `/portal/tickets/${ticket.id}/messages`,
  ])
    expect((await send(colleague, 'GET', path)).status).toBe(404);
  expect(
    (
      await send(colleague, 'POST', `/portal/tickets/${ticket.id}/messages`, {
        content: '我也有这个问题',
      })
    ).status,
  ).toBe(404);
  expect(
    (await send(colleague, 'GET', '/portal/tickets?scope=company')).body.error
      .reason,
  ).toBe('PORTAL_SHARING_OFF');
  const companyRow = (await send(lead, 'GET', `/companies/${company.id}`)).body
    .data;
  await send(lead, 'PATCH', `/companies/${company.id}`, {
    version: companyRow.version,
    shareTickets: true,
  });
  const shared = await send(
    colleague,
    'GET',
    '/portal/tickets?scope=company&status=all',
  );
  expect(shared.body.data.map((t: Body) => [t.id, t.fromMe])).toEqual([
    [ticket.id, false],
  ]);
  expect(
    (await send(colleague, 'GET', '/portal/tickets?status=all')).body.meta
      .total,
  ).toBe(0);
  expect(
    (await send(colleague, 'GET', `/portal/tickets/${ticket.id}`)).status,
  ).toBe(200);
  // The colleague reads Alice's messages as hers, not theirs; every message has exactly these fields.
  const seenByColleague = (
    await send(colleague, 'GET', `/portal/tickets/${ticket.id}/messages`)
  ).body.data as Body[];
  expect(
    seenByColleague.filter((m) => m.kind === 'customer').map((m) => m.fromMe),
  ).toEqual([false, false]);
  for (const message of seenByColleague)
    expect(Object.keys(message).sort()).toEqual(
      [
        'at',
        'author',
        'byAgent',
        'content',
        'files',
        'fromMe',
        'id',
        'kind',
      ].sort(),
    );

  // Another company's customer never does.
  const { session: stranger } = await admit(testApp, lead, carol);
  expect(
    (await send(stranger, 'GET', `/portal/tickets/${ticket.id}`)).status,
  ).toBe(404);
  expect(
    (await send(stranger, 'POST', `/portal/tickets/${ticket.id}/resolve`))
      .status,
  ).toBe(404);
  // Shared with the company, the ticket stays visible there when only a colleague can sign in.
  const aliceNow = (await send(lead, 'GET', `/contacts/${alice.id}`)).body.data;
  await send(lead, 'PATCH', `/contacts/${alice.id}`, {
    version: aliceNow.version,
    portalAccess: false,
  });
  expect(
    (await send(lead, 'GET', `/tickets/${ticket.id}`)).body.data,
  ).toMatchObject({ portalVisible: true, portalAudience: 'company' });
  const shareOn = (await send(lead, 'GET', `/companies/${company.id}`)).body
    .data;
  await send(lead, 'PATCH', `/companies/${company.id}`, {
    version: shareOn.version,
    shareTickets: false,
  });
  expect(
    (await send(lead, 'GET', `/tickets/${ticket.id}`)).body.data,
  ).toMatchObject({ portalVisible: false, portalAudience: null });

  // A closed ticket past the period takes no more messages.
  const done = (await send(lead, 'GET', `/tickets/${ticket.id}`)).body.data;
  expect(
    (
      await send(lead, 'POST', `/lifecycles/tickets/${ticket.id}/fire`, {
        transition: 'changeDoneSubstatus',
        input: { substatusId: 'substatus-closed' },
        requestId: randomUUID(),
        expectVersion: done.version,
      })
    ).status,
  ).toBe(200);
  const aliceOff = (await send(lead, 'GET', `/contacts/${alice.id}`)).body.data;
  const { session: back } = await admit(testApp, lead, aliceOff);
  expect(
    (await send(back, 'GET', `/portal/tickets/${ticket.id}`)).body.data,
  ).toMatchObject({ customerStatus: 'closed', canReply: false });
  const closed = await send(
    back,
    'POST',
    `/portal/tickets/${ticket.id}/messages`,
    { content: '还有一个问题' },
  );
  expect(closed.status).toBe(409);
  expect(closed.body.error.reason).toBe('STATE_CHANGED');
});

test('the portal list sorts by the ticket number and refuses the title', async ({
  testApp,
}) => {
  const { lead, alice } = await world(testApp);
  const { session: customer } = await admit(testApp, lead, alice);
  const submit = async (title: string) =>
    (
      await send(customer, 'POST', '/portal/tickets', {
        title,
        description: '详情',
      })
    ).body.data as Body;
  const first = await submit('第一');
  const second = await submit('第二');
  const listed = async (order: string) => {
    const response = await send(
      customer,
      'GET',
      `/portal/tickets?sort=number&order=${order}`,
    );
    expect(response.status).toBe(200);
    return response.body.data.map((t: Body) => t.id);
  };
  expect(await listed('asc')).toEqual([first.id, second.id]);
  expect(await listed('desc')).toEqual([second.id, first.id]);
  // Chinese text does not order by pinyin in the database: the title is not a sort.
  expect(
    (await send(customer, 'GET', '/portal/tickets?sort=title')).status,
  ).toBe(400);
});

test('the impact a customer chooses sets the priority the administrators gave it', async ({
  testApp,
}) => {
  const { lead, agent, alice } = await world(testApp);
  const { session } = await admit(testApp, lead, alice);
  const submit = async (impact?: string) =>
    send(session, 'POST', '/portal/tickets', {
      title: 'Export fails',
      description: 'It fails.',
      ...(impact ? { impact } : {}),
    });
  const staffView = async (id: string) =>
    (await send(lead, 'GET', `/tickets/${id}`)).body.data;

  // Not sure starts at the priority set for it (normal as shipped), and records no impact.
  const quiet = await staffView((await submit()).body.data.id);
  expect(quiet).toMatchObject({ priority: 'normal', impact: null });
  // The defaults as shipped.
  const stopped = await staffView((await submit('business')).body.data.id);
  expect(stopped).toMatchObject({ priority: 'urgent', impact: 'business' });
  expect((await submit('everyone')).status).toBe(400);

  // Only who manages the workflows changes what an impact means, and the next ticket follows it.
  const read = (await send(lead, 'GET', '/supportSettings/portalImpact')).body
    .data;
  expect(
    (
      await send(agent, 'PUT', '/supportSettings/portalImpact', {
        version: read.version,
        values: { ...read.values, business: 'low' },
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await send(lead, 'PUT', '/supportSettings/portalImpact', {
        version: read.version,
        values: { ...read.values, business: 'not-a-priority' },
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await send(lead, 'PUT', '/supportSettings/portalImpact', {
        version: read.version,
        values: { ...read.values, business: 'high' },
      })
    ).status,
  ).toBe(200);
  const after = await staffView((await submit('business')).body.data.id);
  expect(after).toMatchObject({ priority: 'high', impact: 'business' });
  const changed = (await send(lead, 'GET', '/supportSettings/portalImpact'))
    .body.data;
  expect(
    (
      await send(lead, 'PUT', '/supportSettings/portalImpact', {
        version: changed.version,
        values: { ...changed.values, unsure: 'low' },
      })
    ).status,
  ).toBe(200);
  const unsure = await staffView((await submit()).body.data.id);
  expect(unsure).toMatchObject({ priority: 'low', impact: null });
  // What was already submitted keeps the priority it started with.
  expect((await staffView(stopped.id)).priority).toBe('urgent');
});

test('portal customers can read only published help through the open help center', async ({
  testApp,
  request,
}) => {
  const { lead, agent, alice } = await world(testApp);
  const { session: customer } = await admit(testApp, lead, alice);
  const upload = async (file: File) => {
    const form = new FormData();
    form.append('scope', 'help');
    form.append('scopeId', '');
    form.append('file', file);
    const response = await lead.fetch('/knowledge/docs/upload', {
      method: 'POST',
      headers: {
        origin: 'http://localhost',
        'Idempotency-Key': operationKey(),
      },
      body: form,
    });
    expect(response.status).toBe(200);
    return ((await response.json()) as Body).data.id as string;
  };
  const guide = await upload(
    new File(['Daily backups'], 'guide.md', { type: 'text/markdown' }),
  );
  // The knowledge base stores images without extracting any public text.
  const image = await upload(
    new File(['original bytes'], 'diagram.png', { type: 'image/png' }),
  );
  await expect
    .poll(
      async () =>
        (await send(agent, 'GET', `/knowledge/docs/${guide}`)).body.data.file
          .parseStatus,
    )
    .toBe('ready');

  const versions = `/knowledge/docs/${image}/versions`;
  const file = `/knowledge/docs/${image}/file`;
  const paths = [
    '/knowledge/spaces?scope=help&scopeId=',
    `/knowledge/docs/${guide}`,
    versions,
    file,
  ];
  for (const path of paths) expect((await request(path)).status).toBe(401);

  for (const enabled of [false, true]) {
    const settings = '/supportSettings/helpCenter';
    const current = await send(lead, 'GET', settings);
    const saved = await send(lead, 'PUT', settings, {
      version: current.body.data.version,
      values: { enabled },
    });
    expect(saved.status).toBe(200);
    for (const path of paths) {
      const denied = await customer.fetch(path);
      expect(denied.status).toBe(403);
      expect(await denied.json()).toMatchObject({
        error: { reason: 'PORTAL_ACCOUNT_NOT_ALLOWED' },
      });
      const allowed = await agent.fetch(path);
      expect(allowed.status).toBe(200);
      if (path === versions)
        expect(await allowed.json()).toMatchObject({
          data: [{ docId: image, version: 1 }],
        });
      if (path === file) expect(await allowed.text()).toBe('original bytes');
    }

    const list = await send(customer, 'GET', '/publicHelp');
    const read = await send(customer, 'GET', `/publicHelp/${guide}`);
    if (!enabled) {
      for (const response of [list, read]) {
        expect(response.status).toBe(404);
        expect(response.body.error.reason).toBe('HELP_CENTER_CLOSED');
      }
      continue;
    }
    expect(list.status).toBe(200);
    const ids = list.body.data.map((row: Body) => row.id);
    expect(ids).toContain(guide);
    expect(ids).not.toContain(image);
    expect(read.status).toBe(200);
    expect(read.body.data.content).toBe('Daily backups');
    expect(read.body.data).not.toHaveProperty('file');
    expect((await customer.fetch(`/publicHelp/${image}`)).status).toBe(404);
  }
});

test('a customer account manages no API keys and approves no device sign-in; staff still do', async ({
  testApp,
}) => {
  const { lead, alice } = await world(testApp);
  const { session: customer } = await admit(testApp, lead, alice);

  for (const [method, path, body] of [
    ['POST', '/auth/api-key/create', { name: 'mine' }],
    ['GET', '/auth/api-key/list', undefined],
    ['POST', '/auth/device/approve', { userCode: 'ABCD-EFGH' }],
    ['POST', '/auth/device/deny', { userCode: 'ABCD-EFGH' }],
  ] as const) {
    const refused = await send(customer, method, path, body);
    expect({
      path,
      status: refused.status,
      // Better Auth's endpoints answer in its own shape, `{ code, message }`.
      reason: refused.body.code,
    }).toEqual({
      path,
      status: 403,
      reason: 'PORTAL_ACCOUNT_NOT_ALLOWED',
    });
  }
  const own = await send(customer, 'POST', '/apiKeys', { name: 'mine' });
  expect(own.status).toBe(403);
  expect(own.body.error.reason).toBe('PORTAL_ACCOUNT_NOT_ALLOWED');

  // Staff keep both.
  // The guard lets them through to the key rules, which refuse a key that is its owner in full.
  const key = await send(lead, 'POST', '/auth/api-key/create', { name: 'cli' });
  expect(key.body.code).toBe('SAME_AS_ME_DISABLED');
  expect((await send(lead, 'GET', '/auth/api-key/list')).status).toBe(200);
  const approve = await send(lead, 'POST', '/auth/device/approve', {
    userCode: 'ABCD-EFGH',
  });
  expect(approve.body?.error?.reason).not.toBe('PORTAL_ACCOUNT_NOT_ALLOWED');
  expect(approve.status).not.toBe(403);
});

test('a contact created with portal access signs in with the password answered once, and may be made primary', async ({
  testApp,
}) => {
  const { lead, company, alice } = await world(testApp);
  // Alice is the company's primary contact before the new one takes over.
  const made = await send(lead, 'PATCH', `/contacts/${alice.id}`, {
    version: alice.version,
    primary: true,
  });
  expect(made.status).toBe(200);

  const refused = await send(lead, 'POST', '/contacts', {
    name: 'Dana',
    companyId: company.id,
    portalAccess: true,
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('PORTAL_EMAIL_REQUIRED');

  const created = await send(lead, 'POST', '/contacts', {
    name: 'Erin',
    companyId: company.id,
    email: `erin${worlds}@customer.test`,
    gender: 'female',
    primary: true,
    portalAccess: true,
  });
  expect(created.status).toBe(201);
  expect(created.body.data).toMatchObject({
    gender: 'female',
    primary: true,
    portalAccess: true,
    portal: { enabled: true },
  });
  expect(created.body.previousPrimary).toEqual({
    id: alice.id,
    name: alice.name,
  });
  const password = created.body.data.portal.initialPassword as string;
  expect(password).toEqual(expect.any(String));
  const session = await signIn(testApp, {
    email: created.body.data.email,
    password,
  });
  expect(session.user.id).toEqual(expect.any(String));

  // Staff may choose the initial password instead.
  const chosen = await send(lead, 'POST', '/contacts', {
    name: 'Finn',
    companyId: company.id,
    email: `finn${worlds}@customer.test`,
    portalAccess: true,
    portalPassword: 'Chosen-pass-42',
  });
  expect(chosen.status).toBe(201);
  expect(chosen.body.data.portal.initialPassword).toBe('Chosen-pass-42');
  await signIn(testApp, {
    email: chosen.body.data.email,
    password: 'Chosen-pass-42',
  });
  expect(
    (
      await send(lead, 'POST', '/contacts', {
        name: 'Gus',
        companyId: company.id,
        email: `gus${worlds}@customer.test`,
        portalAccess: true,
        portalPassword: 'short',
      })
    ).status,
  ).toBe(400);

  // The list filters by who can sign in.
  const listed = async (portalAccess: string) =>
    (
      await send(
        lead,
        'GET',
        `/contacts?companyId=${company.id}&portalAccess=${portalAccess}`,
      )
    ).body.data.map((row: Body) => row.name);
  expect(await listed('true')).toEqual(
    expect.arrayContaining(['Erin', 'Finn']),
  );
  expect(await listed('true')).not.toContain(alice.name);
  expect(await listed('false')).toContain(alice.name);
  expect(await listed('false')).not.toContain('Erin');

  // The password is not part of the record afterwards, and Alice is no longer primary.
  const read = await send(lead, 'GET', `/contacts/${created.body.data.id}`);
  expect(read.body.data.portal.initialPassword).toBeUndefined();
  expect(
    (await send(lead, 'GET', `/contacts/${alice.id}`)).body.data.primary,
  ).toBe(false);
});

test('a row previews the latest thing said to the customer, as plain words, never internal work', async ({
  testApp,
}) => {
  const { lead, alice } = await world(testApp);
  const { session: customer } = await admit(testApp, lead, alice);
  const id = (
    await send(customer, 'POST', '/portal/tickets', {
      title: 'Export fails',
      description: 'It **stops** halfway.',
    })
  ).body.data.id as string;
  const preview = async () =>
    (await send(customer, 'GET', '/portal/tickets?scope=mine')).body.data.find(
      (row: Body) => row.id === id,
    ).preview as string | null;
  // The submission, until someone says more.
  expect(await preview()).toBe('It stops halfway.');

  await send(lead, 'POST', `/tickets/${id}/entries`, {
    type: 'reply',
    content: 'See [the guide](https://example.test/guide) and\n\n- try again',
  });
  expect(await preview()).toBe('See the guide and try again');

  await send(lead, 'POST', `/tickets/${id}/entries`, {
    type: 'note',
    content: 'Internal: their contract is at risk',
  });
  expect(await preview()).toBe('See the guide and try again');

  // Only on the list: a ticket's page has the messages.
  const page = await send(customer, 'GET', `/portal/tickets/${id}`);
  expect(page.body.data).not.toHaveProperty('preview');
});

test('the overview shows the company’s services not yet over, and the caller’s own tickets', async ({
  testApp,
  request,
}) => {
  const { lead, company, alice, bob } = await world(testApp);
  const { session: customer } = await admit(testApp, lead, alice);
  const { session: colleague } = await admit(testApp, lead, bob);
  const today = new Date();
  const day = (offset: number) =>
    new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
  const services = (await send(lead, 'GET', '/services?pageSize=100')).body
    .data as Body[];
  const term = (serviceId: string, startDate: string, endDate: string) =>
    send(lead, 'POST', `/companies/${company.id}/services`, {
      serviceId,
      startDate,
      endDate,
    });
  const live = await term(services[0].id, day(-10), day(300));
  expect(live.status).toBe(201);
  const over = await term(services[0].id, day(-100), day(-20));
  expect(over.status).toBe(201);

  const mine = await send(customer, 'POST', '/portal/tickets', {
    title: 'Mine',
    description: 'Mine.',
  });
  expect(mine.status).toBe(201);
  await send(colleague, 'POST', '/portal/tickets', {
    title: 'Theirs',
    description: 'Theirs.',
  });

  const { status, body } = await send(customer, 'GET', '/portal/overview');
  expect(status).toBe(200);
  expect(body.data.services).toEqual([
    {
      id: live.body.data.id,
      name: services[0].name,
      status: 'active',
      startDate: day(-10),
      endDate: day(300),
    },
  ]);
  // Their own, not the colleague's.
  expect(body.data.counts).toEqual({
    inProgress: 1,
    waitingForYou: 0,
    resolved: 0,
    closed: 0,
  });

  // The list narrows to the status the customer is told, and an empty one is empty rather than refused.
  const list = async (status: string) =>
    (
      await send(customer, 'GET', `/portal/tickets?scope=mine&status=${status}`)
    ).body.data.map((row: Body) => row.id);
  expect(await list('inProgress')).toEqual([mine.body.data.id]);
  expect(await list('waitingForYou')).toEqual([]);

  // Part of a number finds it, among what the caller may see and no further.
  const number = String(mine.body.data.number);
  const searched = async (q: string) =>
    (
      await send(
        customer,
        'GET',
        `/portal/tickets?scope=mine&q=${encodeURIComponent(q)}`,
      )
    ).body.data.map((row: Body) => row.id);
  for (const q of [number, `#${number}`, number.slice(-1), number.slice(0, 1)])
    expect(await searched(q)).toEqual([mine.body.data.id]);
  expect(await searched('987654')).toEqual([]);

  // The company's on asking, once it shares them.
  const overviewOfCompany = () =>
    send(customer, 'GET', '/portal/overview?scope=company');
  expect((await overviewOfCompany()).body.error.reason).toBe(
    'PORTAL_SHARING_OFF',
  );
  const companyRow = (await send(lead, 'GET', `/companies/${company.id}`)).body
    .data;
  await send(lead, 'PATCH', `/companies/${company.id}`, {
    version: companyRow.version,
    shareTickets: true,
  });
  const ofCompany = (await overviewOfCompany()).body.data;
  expect(ofCompany.counts).toEqual({
    inProgress: 2,
    waitingForYou: 0,
    resolved: 0,
    closed: 0,
  });
  expect(ofCompany.submitters.map((item: Body) => item.id).sort()).toEqual(
    [alice.id, bob.id].sort(),
  );

  // Narrowed to who submitted them: the list and its counts alike, the choice of people unchanged.
  const ofBob = await send(
    customer,
    'GET',
    `/portal/overview?scope=company&contactId=${bob.id}`,
  );
  expect(ofBob.body.data.counts.inProgress).toBe(1);
  expect(ofBob.body.data.submitters).toHaveLength(2);
  expect(
    ofBob.body.data.submitters.map((item: Body) => item.ticketCount),
  ).toEqual([1, 1]);
  const bobs = await send(
    customer,
    'GET',
    `/portal/tickets?scope=company&status=all&contactId=${bob.id}`,
  );
  expect(bobs.body.data.map((row: Body) => row.title)).toEqual(['Theirs']);

  // Whoever has submitted the most comes first, by name where they are level.
  const names = async () =>
    (await overviewOfCompany()).body.data.submitters.map(
      (item: Body) => item.id,
    );
  const level = [alice, bob].sort((a, b) => a.name.localeCompare(b.name));
  expect(await names()).toEqual(level.map((person) => person.id));
  const busier = level[1];
  const busierSession = busier.id === bob.id ? colleague : customer;
  await send(busierSession, 'POST', '/portal/tickets', {
    title: 'Another',
    description: 'Another.',
  });
  expect(await names()).toEqual([busier.id, level[0].id]);

  // Customers only, with a session.
  expect((await send(lead, 'GET', '/portal/overview')).status).toBe(403);
  expect((await request('/portal/overview')).status).toBe(401);
});

test('a support reply is unread to each customer until they open the ticket', async ({
  testApp,
  request,
}) => {
  const { lead, alice } = await world(testApp);
  const { session: customer } = await admit(testApp, lead, alice);
  const created = await send(customer, 'POST', '/portal/tickets', {
    title: 'Export fails',
    description: 'It stops halfway.',
  });
  expect(created.status).toBe(201);
  const id = created.body.data.id as string;
  const unread = async () =>
    (await send(customer, 'GET', '/portal/tickets?scope=mine')).body.data.find(
      (row: Body) => row.id === id,
    ).unread as boolean;
  const staffWrites = (type: 'note' | 'reply', content: string) =>
    send(lead, 'POST', `/tickets/${id}/entries`, { type, content });

  // Nothing from support yet, and a note is not said to them.
  expect(await unread()).toBe(false);
  await staffWrites('note', 'Internal only');
  expect(await unread()).toBe(false);
  expect((await staffWrites('reply', 'Looking at it')).status).toBe(201);
  expect(await unread()).toBe(true);

  // Reading the ticket alone changes nothing: opening it is said on purpose, and twice is the same.
  await send(customer, 'GET', `/portal/tickets/${id}`);
  expect(await unread()).toBe(true);
  const markRead = () => send(customer, 'POST', `/portal/tickets/${id}/read`);
  const reads = await Promise.all([markRead(), markRead()]);
  expect(reads.map((response) => response.status)).toEqual([200, 200]);
  expect(await unread()).toBe(false);
  expect(
    (await send(customer, 'POST', `/portal/tickets/${id}/read`)).status,
  ).toBe(200);
  expect(await unread()).toBe(false);

  await new Promise((resolve) => setTimeout(resolve, 5));
  await staffWrites('reply', 'Fixed');
  expect(await unread()).toBe(true);

  // Staff are not customers, a missing ticket is missing, and it asks for a session.
  expect((await send(lead, 'POST', `/portal/tickets/${id}/read`)).status).toBe(
    403,
  );
  expect(
    (await send(customer, 'POST', `/portal/tickets/${randomUUID()}/read`))
      .status,
  ).toBe(404);
  expect(
    (
      await request(`/portal/tickets/${id}/read`, {
        method: 'POST',
        headers: { origin: 'http://localhost' },
      })
    ).status,
  ).toBe(401);
});

test('an account is deleted only once nothing rests on it, and a customer’s never here', async ({
  testApp,
}) => {
  const { admin, lead, agent, company, alice, bob } = await world(testApp);
  const remove = (userId: string) =>
    send(admin, 'DELETE', `/users/${userId}?confirm=true`);

  // A customer's account is turned off on the contact, not deleted here.
  const { contact } = await admit(testApp, lead, bob);
  expect(
    (await remove(contact.portal.userId as string)).body.error,
  ).toMatchObject({
    reason: 'CUSTOMER_ACCOUNT_DELETE',
    status: 'FAILED_PRECONDITION',
  });

  // Someone who still owns an open ticket hands it over first.
  const ticket = (
    await send(lead, 'POST', '/tickets', {
      title: '待交接',
      companyId: company.id,
      contactId: alice.id,
      ownerId: agent.user.id,
    })
  ).body.data;
  expect((await remove(agent.user.id)).body.error).toMatchObject({
    reason: 'USER_HAS_OPEN_WORK',
    status: 'FAILED_PRECONDITION',
  });

  // Once it is handed over, the account goes, and what only served it goes too; the timeline keeps naming it.
  const handed = await send(lead, 'PATCH', `/tickets/${ticket.id}`, {
    version: ticket.version,
    ownerId: lead.user.id,
    participantIds: [agent.user.id],
  });
  expect(handed.status).toBe(200);
  const removed = await remove(agent.user.id);
  expect(removed.status).toBeLessThan(300);
  expect((await send(admin, 'GET', `/users/${agent.user.id}`)).status).toBe(
    404,
  );
  const after = (await send(lead, 'GET', `/tickets/${ticket.id}`)).body.data;
  expect(after.participants.map((p: Body) => p.id)).not.toContain(
    agent.user.id,
  );
});

test('portal account email races roll back contact creation and edits', async ({
  app,
  testApp,
  connection,
}) => {
  const { lead, agent, company, alice } = await world(testApp);
  const { contact } = await admit(testApp, lead, alice);
  const accounts = app.container.resolve(userAdministrationServiceToken);
  const scoped = accounts.withConnection.bind(accounts);
  // Force the real user email constraint inside the account write, after contact validation.
  const scope = vi
    .spyOn(accounts, 'withConnection')
    .mockImplementation((tx) => {
      const service = scoped(tx);
      async function collide(): Promise<never> {
        await tx.query
          .updateTable('user')
          .set({ email: lead.user.email })
          .where('id', '=', agent.user.id)
          .execute();
        throw new Error('Expected a unique user email constraint');
      }
      vi.spyOn(service, 'create').mockImplementation(collide);
      vi.spyOn(service, 'update').mockImplementation(collide);
      return service;
    });
  const email = randomUUID() + '@customer.test';
  const conflict = {
    status: 409,
    body: { error: { status: 'ALREADY_EXISTS', reason: 'PORTAL_EMAIL_TAKEN' } },
  };
  try {
    expect(
      await send(lead, 'POST', '/contacts', {
        companyId: company.id,
        name: 'New contact',
        email,
        portalAccess: true,
      }),
    ).toMatchObject(conflict);
    expect(
      await send(lead, 'PATCH', '/contacts/' + contact.id, {
        version: contact.version,
        email,
      }),
    ).toMatchObject(conflict);
  } finally {
    scope.mockRestore();
  }
  expect(
    await connection.repository('contacts').exists({ filter: { email } }),
  ).toBe(false);
  expect(
    await connection
      .repository('contacts')
      .findOne({ filter: { id: contact.id } }),
  ).toMatchObject({ email: contact.email, version: contact.version });
});
