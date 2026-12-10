import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { createSupportTestServer } from '../helpers/support-test-server.js';
import { addDays, localDate } from '../../server/support/values.js';

// The company list's ticket counts, service summary and the orders they give it.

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

const HOUR = 3_600_000;

test('each company carries its open-ticket counts and its service, and orders by attention', async ({
  testApp,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, 'listlead', ['support-supervisor']);

  async function company(name: string) {
    const created = await send(lead, 'POST', '/companies', {
      name,
      ownerId: lead.user.id,
    });
    expect(created.status).toBe(201);
    const contact = await send(lead, 'POST', '/contacts', {
      name: '联系人',
      companyId: created.body.data.id,
    });
    return {
      id: created.body.data.id as string,
      contactId: contact.body.data.id as string,
    };
  }

  type Sla = 'quiet' | 'breached' | 'atRisk';
  async function ticket(
    of: { id: string; contactId: string },
    {
      priority = 'normal',
      status = 'open',
      sla = 'quiet',
    }: { priority?: string; status?: string; sla?: Sla } = {},
  ) {
    const created = await send(lead, 'POST', '/tickets', {
      title: '设备故障',
      companyId: of.id,
      contactId: of.contactId,
      priority,
    });
    expect(created.status).toBe(201);
    const now = Date.now();
    await connection.query
      .updateTable('tickets')
      .set({
        status,
        slaBreached: sla === 'breached',
        slaDueAt: new Date(now + (sla === 'breached' ? -HOUR : 24 * HOUR)),
        slaWarnAt: new Date(now + (sla === 'quiet' ? 12 * HOUR : -HOUR)),
      })
      .where('id', '=', created.body.data.id)
      .execute();
  }

  // One company with tickets in every state.
  const mixed = await company('统计测试公司');
  await ticket(mixed, { priority: 'urgent', sla: 'breached' });
  await ticket(mixed, { sla: 'atRisk' });
  await ticket(mixed, { priority: 'high', status: 'paused' });
  await ticket(mixed, { priority: 'urgent', status: 'done', sla: 'breached' });
  const today = localDate();
  expect(
    (
      await send(lead, 'POST', `/companies/${mixed.id}/services`, {
        serviceId: 'service-standard',
        startDate: addDays(today, -30),
        endDate: addDays(today, 200),
      })
    ).status,
  ).toBe(201);

  const listed = await send(lead, 'GET', '/companies?q=统计测试');
  expect(listed.status).toBe(200);
  expect(listed.body.data).toHaveLength(1);
  expect(listed.body.data[0]).toMatchObject({
    id: mixed.id,
    ticketStats: {
      openTickets: 3,
      breachedTickets: 1,
      atRiskTickets: 1,
      urgentTickets: 1,
    },
    service: { state: 'active', endsAt: addDays(today, 200) },
  });
  expect(listed.body.data[0].service.services).toEqual([expect.any(String)]);
  expect(listed.body.data[0].ticketStats.lastTicketActivityAt).toEqual(
    expect.any(String),
  );

  // The contact list counts the tickets each contact raised, as the company list counts a company's.
  const contacts = await send(lead, 'GET', `/contacts?companyId=${mixed.id}`);
  expect(contacts.status).toBe(200);
  expect(contacts.body.data).toEqual([
    expect.objectContaining({
      id: mixed.contactId,
      ticketStats: expect.objectContaining({
        openTickets: 3,
        breachedTickets: 1,
        atRiskTickets: 1,
        urgentTickets: 1,
        lastTicketActivityAt: expect.any(String),
      }),
    }),
  ]);

  // Ordered by attention: breached first, then at risk, then the most open, then the rest by their update.
  const quiet = await company('排序测试-无工单');
  const busy = await company('排序测试-工单多');
  await ticket(busy);
  await ticket(busy);
  await ticket(busy);
  const risky = await company('排序测试-有风险');
  await ticket(risky, { sla: 'atRisk' });
  await ticket(risky, { sla: 'atRisk' });
  const late = await company('排序测试-已超时');
  await ticket(late, { sla: 'breached' });
  // A company whose only ticket is done counts as having none open.
  const settled = await company('排序测试-已完成');
  await ticket(settled, { status: 'done', sla: 'breached' });
  await send(lead, 'POST', `/companies/${quiet.id}/services`, {
    serviceId: 'service-standard',
    startDate: addDays(today, -100),
    endDate: addDays(today, 5),
  });
  await send(lead, 'POST', `/companies/${settled.id}/services`, {
    serviceId: 'service-standard',
    startDate: addDays(today, -100),
    endDate: addDays(today, -1),
  });

  // The companies without open tickets follow by their update, newest first.
  for (const [id, hoursAgo] of [
    [settled.id, 1],
    [quiet.id, 2],
  ] as const)
    await connection.query
      .updateTable('companies')
      .set({ updatedAt: new Date(Date.now() - hoursAgo * HOUR) })
      .where('id', '=', id)
      .execute();

  const ids = (body: Body) => body.data.map((row: Body) => row.id);
  const attention = await send(
    lead,
    'GET',
    '/companies?q=排序测试&sort=attention',
  );
  expect(ids(attention.body)).toEqual([
    late.id,
    risky.id,
    busy.id,
    settled.id,
    quiet.id,
  ]);
  expect(attention.body.meta.total).toBe(5);
  // The order holds across pages: the second page continues where the first stopped.
  const second = await send(
    lead,
    'GET',
    '/companies?q=排序测试&sort=attention&page=2&pageSize=2',
  );
  expect(ids(second.body)).toEqual([busy.id, settled.id]);
  const third = await send(
    lead,
    'GET',
    '/companies?q=排序测试&sort=attention&page=3&pageSize=2',
  );
  expect(ids(third.body)).toEqual([quiet.id]);

  const byOpen = await send(
    lead,
    'GET',
    '/companies?q=排序测试&sort=openTickets',
  );
  expect(ids(byOpen.body)).toEqual([
    busy.id,
    risky.id,
    late.id,
    settled.id,
    quiet.id,
  ]);

  // Ascending turns the whole order round, across pages too.
  const reversed = await send(
    lead,
    'GET',
    '/companies?q=排序测试&sort=attention&order=asc',
  );
  expect(ids(reversed.body)).toEqual([...ids(attention.body)].reverse());
  const secondPage = await send(
    lead,
    'GET',
    '/companies?q=排序测试&sort=attention&order=asc&pageSize=2&page=2',
  );
  expect(ids(secondPage.body)).toEqual(
    [...ids(attention.body)].reverse().slice(2, 4),
  );

  // By the owner's name in pinyin order, either way round.
  const collator = new Intl.Collator('zh-CN');
  for (const order of ['asc', 'desc'] as const) {
    const byOwner = await send(
      lead,
      'GET',
      `/companies?q=排序测试&sort=owner&order=${order}`,
    );
    expect(byOwner.status).toBe(200);
    const owners = (byOwner.body.data as Body[]).map((row) =>
      String((row.owner as Body | null)?.name ?? ''),
    );
    expect(owners).toHaveLength(5);
    expect(owners).toEqual(
      [...owners].sort(
        (a, b) => (order === 'asc' ? 1 : -1) * collator.compare(a, b),
      ),
    );
  }

  // By the last ticket change: companies with tickets first, the one without last.
  const byActivity = await send(
    lead,
    'GET',
    '/companies?q=排序测试&sort=lastTicketActivity',
  );
  expect(byActivity.status).toBe(200);
  expect(ids(byActivity.body).at(-1)).toBe(quiet.id);
  expect(ids(byActivity.body)).toHaveLength(5);

  const services = Object.fromEntries(
    attention.body.data.map((row: Body) => [row.id, row.service]),
  );
  expect(services[quiet.id]).toMatchObject({
    state: 'expiring',
    endsAt: addDays(today, 5),
  });
  expect(services[quiet.id].services).toHaveLength(1);
  expect(services[settled.id]).toMatchObject({
    state: 'expired',
    endsAt: addDays(today, -1),
  });
  expect(services[settled.id].services).toHaveLength(1);
  expect(services[busy.id]).toEqual({
    state: 'none',
    endsAt: null,
    services: [],
  });
  // Filtered by where the service stands, as the rows read it.
  const byService = async (state: string) => {
    const response = await send(
      lead,
      'GET',
      `/companies?q=排序测试&service=${state}`,
    );
    expect(response.status).toBe(200);
    return ids(response.body).sort();
  };
  expect(await byService('expiring')).toEqual([quiet.id]);
  expect(await byService('expired')).toEqual([settled.id]);
  expect(await byService('active')).toEqual([]);
  expect(await byService('none')).toEqual([busy.id, risky.id, late.id].sort());
  expect((await send(lead, 'GET', '/companies?service=unknown')).status).toBe(
    400,
  );
});

test('without ticket view the list has no ticket counts and orders by update', async ({
  testApp,
  app,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, 'listlead2', [
    'support-supervisor',
  ]);
  await app.container.resolve(authorizationToken).permissionSets.create({
    key: 'companies-reader',
    grants: [
      {
        resource: { type: 'composite', id: 'support.companies' },
        actions: [
          {
            action: 'view',
            policy: {
              type: 'composite',
              scopes: { companies: 'allRecords' },
            },
          },
        ],
      },
      {
        resource: { type: 'composite', id: 'support.contacts' },
        actions: [
          {
            action: 'view',
            policy: {
              type: 'composite',
              scopes: { contacts: 'allRecords', companies: 'allRecords' },
            },
          },
        ],
      },
    ],
  });
  const reader = await person(testApp, admin, 'listreader', [
    'companies-reader',
  ]);

  const older = await send(lead, 'POST', '/companies', {
    name: '无权限测试-旧',
    ownerId: lead.user.id,
  });
  const newer = await send(lead, 'POST', '/companies', {
    name: '无权限测试-新',
    ownerId: lead.user.id,
  });
  const contact = await send(lead, 'POST', '/contacts', {
    name: '联系人',
    companyId: older.body.data.id,
  });
  expect(
    (
      await send(lead, 'POST', '/tickets', {
        title: '设备故障',
        companyId: older.body.data.id,
        contactId: contact.body.data.id,
      })
    ).status,
  ).toBe(201);

  await connection.query
    .updateTable('companies')
    .set({ updatedAt: new Date(Date.now() - HOUR) })
    .where('id', '=', older.body.data.id)
    .execute();

  // The supervisor sees the ticket and puts its company first.
  const seen = await send(
    lead,
    'GET',
    '/companies?q=无权限测试&sort=attention',
  );
  expect(seen.body.data.map((row: Body) => row.id)).toEqual([
    older.body.data.id,
    newer.body.data.id,
  ]);

  // Who may not view tickets gets no counts, nor services, and the latest updated first.
  const listed = await send(
    reader,
    'GET',
    '/companies?q=无权限测试&sort=attention',
  );
  expect(listed.status).toBe(200);
  expect(listed.body.data.map((row: Body) => row.id)).toEqual([
    newer.body.data.id,
    older.body.data.id,
  ]);
  for (const row of listed.body.data)
    expect(row).toMatchObject({ ticketStats: null, service: null });
  // Nor on the contacts.
  const contacts = await send(
    reader,
    'GET',
    `/contacts?companyId=${older.body.data.id}`,
  );
  expect(contacts.status).toBe(200);
  expect(contacts.body.data).toEqual([
    expect.objectContaining({ id: contact.body.data.id, ticketStats: null }),
  ]);
});
