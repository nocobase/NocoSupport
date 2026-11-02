import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { createStandaloneServer } from '../../server/standalone.js';
import {
  companiesResource,
  companyServicesResource,
  contactsResource,
} from '../../server/support/resources.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    // The example service catalog: tickets need a default service.
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Session = Awaited<ReturnType<typeof signIn>>;

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: {
    'content-type': 'application/json',
    origin: 'http://localhost',
    'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
  },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
) {
  const response = await session.fetch(path, json(method, body));
  const text = await response.text();
  return {
    status: response.status,
    body: text ? (JSON.parse(text) as Record<string, any>) : undefined,
  };
}

/** A person holding the given permission sets, signed in. */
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

const emptyTargets = Object.fromEntries(
  ['urgent', 'high', 'normal', 'low'].map((priority) => [
    priority,
    { firstResponse: null, nextResponse: null, resolution: 60 },
  ]),
);

test('declares every route and asks for a session', async ({
  app,
  request,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const path of [
    '/companies',
    '/contacts',
    '/services',
    '/supportAssignees',
  ])
    expect((await request(path)).status).toBe(401);
});

test('an agent works with companies and contacts but cannot delete or sell services', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, 'agent', ['support-agent']);
  const nobody = await person(testApp, admin, 'nobody', []);

  expect((await send(nobody, 'GET', '/companies')).status).toBe(403);
  expect((await send(nobody, 'POST', '/companies', { name: '' })).status).toBe(
    403,
  );

  const company = await send(agent, 'POST', '/companies', {
    name: ' 远山科技 ',
    ownerId: agent.user.id,
  });
  expect(company.status).toBe(201);
  const companyId = company.body!.data.id as string;
  expect(company.body!.data).toMatchObject({
    name: '远山科技',
    status: 'active',
    version: 1,
  });

  const contact = await send(agent, 'POST', '/contacts', {
    name: '李雷',
    companyId,
    phone: '+86 138 0000 5217',
    email: 'Li@Example.com',
  });
  expect(contact.status).toBe(201);
  expect(contact.body!.data).toMatchObject({
    phone: '13800005217',
    email: 'li@example.com',
    ownerId: agent.user.id,
  });

  const detail = await send(agent, 'GET', `/companies/${companyId}`);
  expect(detail.body!.data).toMatchObject({
    contactCount: 1,
    serviceCount: 0,
    can: { edit: true, delete: false },
  });

  expect((await send(agent, 'DELETE', `/companies/${companyId}`)).status).toBe(
    403,
  );
  expect(
    (
      await send(agent, 'POST', `/companies/${companyId}/services`, {
        serviceId: 'service-standard',
        startDate: '2026-01-01',
        endDate: '2026-12-31',
      })
    ).status,
  ).toBe(403);
  expect(
    (await send(agent, 'GET', `/companies/${companyId}/services`)).status,
  ).toBe(200);
  expect((await send(agent, 'GET', '/services')).status).toBe(403);
});

test('a short name is optional, searchable, and shown on ticket rows', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, 'namer', ['support-agent']);

  const created = await send(agent, 'POST', '/companies', {
    name: '深圳远山医疗器械科技有限公司',
    shortName: ' 远山医疗 ',
    ownerId: agent.user.id,
  });
  expect(created.status).toBe(201);
  const company = created.body!.data;
  expect(company).toMatchObject({ shortName: '远山医疗' });
  const plain = await send(agent, 'POST', '/companies', {
    name: '近水物流',
    ownerId: agent.user.id,
  });
  expect(plain.body!.data).toMatchObject({ shortName: null });

  // A search finds a company by either name.
  const found = await send(agent, 'GET', '/companies?q=远山医疗');
  expect(found.body!.data.map((row: { id: string }) => row.id)).toEqual([
    company.id,
  ]);
  const options = await send(
    agent,
    'GET',
    '/ticketOptions/companies?q=远山医疗',
  );
  expect(options.body!.data).toEqual([
    {
      id: company.id,
      name: '深圳远山医疗器械科技有限公司',
      shortName: '远山医疗',
      status: 'active',
    },
  ]);

  const contact = await send(agent, 'POST', '/contacts', {
    name: '韩梅梅',
    companyId: company.id,
  });
  const ticket = await send(agent, 'POST', '/tickets', {
    title: '设备无法开机',
    description: '客户说按电源键没有反应。',
    companyId: company.id,
    contactId: contact.body!.data.id,
    ownerId: agent.user.id,
  });
  expect(ticket.status).toBe(201);
  const rows = await send(agent, 'GET', `/tickets?companyId=${company.id}`);
  expect(rows.body!.data[0].company).toEqual({
    id: company.id,
    name: '深圳远山医疗器械科技有限公司',
    shortName: '远山医疗',
  });

  // Too long is refused; null clears it.
  expect(
    (
      await send(agent, 'PATCH', `/companies/${company.id}`, {
        version: company.version,
        shortName: 'x'.repeat(65),
      })
    ).status,
  ).toBe(400);
  const cleared = await send(agent, 'PATCH', `/companies/${company.id}`, {
    version: company.version,
    shortName: null,
  });
  expect(cleared.status).toBe(200);
  expect(cleared.body!.data).toMatchObject({ shortName: null });
});

test('a supervisor manages services, primary contacts and conflicts', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, 'lead', ['support-supervisor']);

  const companyId = (
    await send(lead, 'POST', '/companies', {
      name: '北辰制造',
      ownerId: lead.user.id,
    })
  ).body!.data.id as string;

  // Two services on one company, one of them added twice for two terms.
  for (const term of [
    {
      serviceId: 'service-standard',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
    },
    {
      serviceId: 'service-standard',
      startDate: '2026-01-01',
      endDate: '2099-12-31',
    },
    {
      serviceId: 'service-premium',
      startDate: '2099-01-01',
      endDate: '2099-12-31',
    },
  ])
    expect(
      (await send(lead, 'POST', `/companies/${companyId}/services`, term))
        .status,
    ).toBe(201);
  const services = await send(lead, 'GET', `/companies/${companyId}/services`);
  expect(
    services.body!.data.map((s: { status: string }) => s.status).sort(),
  ).toEqual(['active', 'expired', 'notStarted']);
  const before = await send(lead, 'POST', `/companies/${companyId}/services`, {
    serviceId: 'service-standard',
    startDate: '2026-05-01',
    endDate: '2026-01-01',
  });
  expect(before.body!.error.reason).toBe('END_BEFORE_START');

  expect(
    (await send(lead, 'DELETE', `/companies/${companyId}`)).body!.error.reason,
  ).toBe('COMPANY_IN_USE');
  expect(
    (await send(lead, 'DELETE', '/services/service-premium')).body!.error
      .reason,
  ).toBe('SERVICE_IN_USE');
  expect(
    (await send(lead, 'DELETE', '/services/service-standard')).body!.error
      .reason,
  ).toBe('DEFAULT_SERVICE_REQUIRED');

  // Making another service the default leaves exactly one.
  const premium = (await send(lead, 'GET', '/services/service-premium')).body!
    .data;
  const {
    id: _id,
    companyCount: _count,
    updatedAt: _updated,
    ...fields
  } = premium;
  const promoted = await send(lead, 'PATCH', '/services/service-premium', {
    ...fields,
    isDefault: true,
  });
  expect(promoted.status).toBe(200);
  const catalog = (await send(lead, 'GET', '/services')).body!.data as {
    id: string;
    isDefault: boolean;
  }[];
  expect(catalog.filter((s) => s.isDefault).map((s) => s.id)).toEqual([
    'service-premium',
  ]);

  const custom = await send(lead, 'POST', '/services', {
    name: '工作日支持',
    sort: 30,
    enabled: true,
    isDefault: false,
    hoursMode: 'custom',
    workDays: [1, 2, 3, 4, 5],
    dayStart: '18:00',
    dayEnd: '09:00',
    timezone: 'Asia/Shanghai',
    warnPercent: 20,
    targets: emptyTargets,
  });
  expect(custom.body!.error.reason).toBe('DAY_END_BEFORE_START');

  // One primary contact per company.
  const first = (
    await send(lead, 'POST', '/contacts', { name: '甲', companyId })
  ).body!.data;
  const second = (
    await send(lead, 'POST', '/contacts', { name: '乙', companyId })
  ).body!.data;
  const madeFirst = await send(lead, 'PATCH', `/contacts/${first.id}`, {
    version: first.version,
    primary: true,
  });
  expect(madeFirst.body!.previousPrimary).toBeNull();
  const madeSecond = await send(lead, 'PATCH', `/contacts/${second.id}`, {
    version: second.version,
    primary: true,
  });
  expect(madeSecond.body!.previousPrimary).toEqual({
    id: first.id,
    name: '甲',
  });
  const primaries = (
    await send(lead, 'GET', `/contacts?companyId=${companyId}`)
  ).body!.data.filter((c: { primary: boolean }) => c.primary);
  expect(primaries.map((c: { id: string }) => c.id)).toEqual([second.id]);

  // A stale version is refused with the latest record.
  const stale = await send(lead, 'PATCH', `/companies/${companyId}`, {
    version: 1,
    city: '杭州',
  });
  expect(stale.status).toBe(200);
  const conflict = await send(lead, 'PATCH', `/companies/${companyId}`, {
    version: 1,
    city: '上海',
  });
  expect(conflict.status).toBe(409);
  expect(conflict.body!.error).toMatchObject({
    reason: 'RECORD_CHANGED',
    metadata: { record: { city: '杭州', version: 2 } },
  });
  expect(
    (
      await send(lead, 'PATCH', `/companies/${companyId}`, {
        version: 2,
        country: 'ZZ',
      })
    ).body!.error.reason,
  ).toBe('COUNTRY_INVALID');
});

test('the seeded permission sets grant what the declarations define', async ({
  connection,
}) => {
  const rows = await connection.query
    .selectFrom('authorizationPermissionSets')
    .select(['key', 'grants'])
    .where('key', 'in', ['support-agent', 'support-supervisor'])
    .execute();
  const grants = Object.fromEntries(
    rows.map((row) => {
      const stored: unknown =
        typeof row.grants === 'string' ? JSON.parse(row.grants) : row.grants;
      return [
        String(row.key),
        typeof stored === 'string' ? JSON.parse(stored) : stored,
      ];
    }),
  );
  const all = 'allRecords';
  const contacts = { contacts: all, companies: all };
  const services = { companyServices: all, services: all };
  expect(grants['support-supervisor']).toEqual(
    expect.arrayContaining([
      companiesResource.reference().grant({
        view: { companies: all },
        create: { companies: all },
        edit: { companies: all },
        delete: { companies: all },
      }),
      contactsResource.reference().grant({
        view: contacts,
        create: contacts,
        edit: contacts,
        delete: { contacts: all },
      }),
      companyServicesResource.reference().grant({
        view: { ...services, companies: all },
        create: { ...services, companies: all },
        edit: services,
        delete: services,
      }),
    ]),
  );
  expect(grants['support-agent']).toEqual(
    expect.arrayContaining([
      contactsResource
        .reference()
        .grant({ view: contacts, create: contacts, edit: contacts }),
      companyServicesResource
        .reference()
        .grant({ view: { ...services, companies: all } }),
    ]),
  );
});
