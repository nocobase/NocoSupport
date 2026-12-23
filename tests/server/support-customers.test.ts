import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { resourceGrant } from '../helpers/support-grants.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import {
  companiesResource,
  companyServicesResource,
  contactsResource,
} from '../../server/support/resources.js';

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

test('the people to choose from carry the roles assigned to them, as the mention list shows them', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, 'rolesagent', ['support-agent']);
  await person(testApp, admin, 'rolesnobody', []);
  const people = (await send(agent, 'GET', '/supportAssignees?q=roles')).body
    .data as Body[];
  expect(people.find((one) => one.name === 'rolesagent')).toMatchObject({
    roles: [
      {
        key: 'support-agent',
        title: { key: 'authz.permissionSets.agent', ns: expect.any(String) },
      },
    ],
  });
  expect(people.find((one) => one.name === 'rolesnobody')).toMatchObject({
    roles: [],
  });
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
      logo: null,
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
    logo: null,
  });

  // At most twenty characters, in any language; null clears it.
  for (const shortName of ['远'.repeat(21), 'x'.repeat(21)])
    expect(
      (
        await send(agent, 'PATCH', `/companies/${company.id}`, {
          version: company.version,
          shortName,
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

test('names are held to a count of characters, the same in every language', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, 'widths', ['support-agent']);
  const company = (name: string) =>
    send(agent, 'POST', '/companies', { name, ownerId: agent.user.id });

  expect((await company('字'.repeat(101))).status).toBe(400);
  expect((await company('x'.repeat(101))).status).toBe(400);
  expect((await company('字'.repeat(100))).status).toBe(201);
  const wide = await company('x'.repeat(100));
  expect(wide.status).toBe(201);
  // A letter with a combining mark is one character seen.
  expect((await company('e\u0301'.repeat(100))).status).toBe(201);

  const contact = (name: string) =>
    send(agent, 'POST', '/contacts', {
      name,
      companyId: wide.body!.data.id,
    });
  expect((await contact('字'.repeat(101))).status).toBe(400);
  expect((await contact('x'.repeat(100))).status).toBe(201);
});

test('lists sort by codes and flags but not by free text', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, 'sorter', ['support-agent']);

  const create = async (body: Record<string, unknown>) =>
    (
      await send(agent, 'POST', '/companies', {
        ownerId: agent.user.id,
        ...body,
      })
    ).body!.data as { id: string; version: number };
  const partner = await create({
    name: '甲方',
    type: 'partner',
    industry: 'retail',
  });
  const direct = await create({ name: '乙方', type: 'direct' });
  const untyped = await create({ name: '丙方', industry: 'energy' });
  const ids = async (path: string) =>
    (await send(agent, 'GET', path)).body!.data.map(
      (row: { id: string }) => row.id,
    );

  // Codes sort by their stored value, and a missing one comes last either way.
  const mine = `/companies?ownerId=${agent.user.id}`;
  expect(await ids(`${mine}&sort=type&order=asc`)).toEqual([
    direct.id,
    partner.id,
    untyped.id,
  ]);
  expect(await ids(`${mine}&sort=industry&order=desc`)).toEqual([
    partner.id,
    untyped.id,
    direct.id,
  ]);
  for (const sort of ['name', 'shortName'])
    expect((await send(agent, 'GET', `/companies?sort=${sort}`)).status).toBe(
      400,
    );

  const contact = async (name: string) =>
    (
      await send(agent, 'POST', '/contacts', {
        name,
        companyId: partner.id,
      })
    ).body!.data as { id: string; version: number };
  const plain = await contact('张三');
  const main = await contact('李四');
  const gone = await contact('王五');
  expect(
    (
      await send(agent, 'PATCH', `/contacts/${main.id}`, {
        version: main.version,
        primary: true,
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await send(agent, 'PATCH', `/contacts/${gone.id}`, {
        version: gone.version,
        employed: false,
      })
    ).status,
  ).toBe(200);

  // Ties keep the stable id order, so only the flagged contact's place is asserted.
  const contacts = `/contacts?companyId=${partner.id}`;
  expect((await ids(`${contacts}&sort=primary&order=desc`))[0]).toBe(main.id);
  expect((await ids(`${contacts}&sort=employed&order=asc`))[0]).toBe(gone.id);
  expect(await ids(`${contacts}&sort=employed&order=desc`)).toContain(plain.id);
  for (const sort of ['name', 'email', 'company'])
    expect((await send(agent, 'GET', `/contacts?sort=${sort}`)).status).toBe(
      400,
    );
});

test('a unique key collision after validation rolls back creates and edits', async ({
  testApp,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const companyId = (
    await send(admin, 'POST', '/companies', {
      name: 'Acme',
      ownerId: admin.user.id,
    })
  ).body!.data.id;
  const {
    id: _id,
    companyCount: _count,
    updatedAt: _updated,
    version: _version,
    ...service
  } = (await send(admin, 'GET', '/services/service-premium')).body!.data;
  for (const [collection, fields, reason] of [
    ['services', { ...service, isDefault: false }, 'SERVICE_NAME_TAKEN'],
    ['tags', { color: 'red' }, 'TAG_NAME_TAKEN'],
    ['contacts', {}, 'EMAIL_TAKEN'],
  ] as const) {
    const path = '/' + collection;
    const input = (name: string) => ({
      ...fields,
      name,
      ...(collection === 'contacts' ? { email: name + '@example.test' } : {}),
    });
    const create = (name: string) =>
      send(
        admin,
        'POST',
        path,
        collection === 'contacts' ? { ...input(name), companyId } : input(name),
      );
    const first = await create('first');
    expect(first.status).toBe(201);
    const second = await create('second');
    expect(second.status).toBe(201);
    const { id, version } = second.body!.data;
    // Force the real database constraint after the route's preflight check, without timing two connections.
    const off = connection.onRepositoryMutation(
      { id: 'duplicate-' + collection, collections: [collection] },
      {
        inTransaction: async (_, tx) => {
          await tx.query
            .updateTable(collection)
            .set(
              collection === 'contacts'
                ? { email: 'first@example.test' }
                : { name: 'first' },
            )
            .where('name', '=', 'racing')
            .execute();
        },
      },
    );
    try {
      const conflict = {
        status: 409,
        body: { error: { status: 'ALREADY_EXISTS', reason } },
      };
      expect(await create('racing')).toMatchObject(conflict);
      expect(
        await send(admin, 'PATCH', path + '/' + id, {
          ...input('racing'),
          version,
        }),
      ).toMatchObject(conflict);
    } finally {
      off();
    }
    expect(
      await connection
        .repository(collection)
        .exists({ filter: { name: 'racing' } }),
    ).toBe(false);
    expect(
      await connection.repository(collection).findOne({ filter: { id } }),
    ).toMatchObject({ name: 'second', version });
  }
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
      startDate: '2100-01-01',
      endDate: '2100-12-31',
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

  // One service at a time: another service may start only once this one has ended, and an edit is held to the same.
  const overlap = (startDate: string, endDate: string, serviceId: string) =>
    send(lead, 'POST', `/companies/${companyId}/services`, {
      serviceId,
      startDate,
      endDate,
    });
  const taken = services.body!.data.find(
    (s: { status: string }) => s.status === 'notStarted',
  ) as { id: string; serviceId: string; endDate: string; version: number };
  const otherService =
    taken.serviceId === 'service-premium'
      ? 'service-standard'
      : 'service-premium';
  expect(
    (await overlap('2100-06-01', '2100-06-30', otherService)).body!.error
      .reason,
  ).toBe('SERVICE_TERM_OVERLAP');
  // The same service may overlap itself, as an early renewal does.
  const renewal = await overlap('2100-06-01', '2101-06-30', taken.serviceId);
  expect(renewal.status).toBe(201);
  const after = await overlap('2101-07-01', '2101-07-31', otherService);
  expect(after.status).toBe(201);
  expect(
    (
      await send(lead, 'PATCH', `/companyServices/${after.body!.data.id}`, {
        version: after.body!.data.version,
        startDate: '2101-06-30',
      })
    ).body!.error.reason,
  ).toBe('SERVICE_TERM_OVERLAP');
  for (const added of [renewal, after])
    await send(lead, 'DELETE', `/companyServices/${added.body!.data.id}`);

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
    warnBefore: Object.fromEntries(
      Object.keys(emptyTargets).map((priority) => [
        priority,
        { firstResponse: null, nextResponse: null, resolution: null },
      ]),
    ),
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

test('keeps a service only tickets still use, saying so', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, 'keeper', ['support-supervisor']);
  const companyId = (
    await send(lead, 'POST', '/companies', {
      name: '南山物流',
      ownerId: lead.user.id,
    })
  ).body!.data.id as string;
  const contactId = (
    await send(lead, 'POST', '/contacts', { name: '甲', companyId })
  ).body!.data.id as string;
  // The company has no service of its own, so its ticket opens under the default one.
  const ticket = await send(lead, 'POST', '/tickets', {
    title: '无法登录',
    companyId,
    contactId,
  });
  expect(ticket.status).toBe(201);
  const {
    id: _id,
    companyCount: _count,
    updatedAt: _updated,
    ...fields
  } = (await send(lead, 'GET', '/services/service-premium')).body!.data;
  expect(
    (
      await send(lead, 'PATCH', '/services/service-premium', {
        ...fields,
        isDefault: true,
      })
    ).status,
  ).toBe(200);

  const refused = await send(lead, 'DELETE', '/services/service-standard');
  expect(refused.status).toBe(400);
  expect(refused.body!.error.reason).toBe('SERVICE_IN_USE');
  expect((await send(lead, 'GET', '/services/service-standard')).status).toBe(
    200,
  );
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
      resourceGrant(companiesResource, {
        view: { companies: all },
        create: {},
        edit: { companies: all },
        delete: { companies: all },
      }),
      resourceGrant(contactsResource, {
        view: contacts,
        create: { companies: all },
        edit: contacts,
        delete: { contacts: all },
      }),
      resourceGrant(companyServicesResource, {
        view: { ...services, companies: all },
        create: { services: all, companies: all },
        edit: services,
        delete: services,
      }),
    ]),
  );
  expect(grants['support-agent']).toEqual(
    expect.arrayContaining([
      resourceGrant(contactsResource, {
        view: contacts,
        create: { companies: all },
        edit: contacts,
      }),
      resourceGrant(companyServicesResource, {
        view: { ...services, companies: all },
      }),
    ]),
  );
});
