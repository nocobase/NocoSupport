import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { createStandaloneServer } from '../../server/standalone.js';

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

test("a company's LinkedIn page and annual revenue", async ({ testApp }) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  expect(
    (
      await send(admin, 'POST', '/users', {
        name: 'lead',
        username: 'lead',
        email: 'lead@example.test',
        password: 'Support-test-123!',
        roleScopes: { app: ['support-supervisor'] },
      })
    ).status,
  ).toBe(201);
  const lead = await signIn(testApp, {
    username: 'lead',
    password: 'Support-test-123!',
  });
  let company = (
    await send(lead, 'POST', '/companies', {
      name: 'Acme Robotics',
      ownerId: lead.user.id,
    })
  ).body!.data;
  expect(company).toMatchObject({
    linkedin: null,
    annualRevenue: null,
    currency: null,
  });
  const patch = async (values: Record<string, unknown>) => {
    const answer = await send(lead, 'PATCH', `/companies/${company.id}`, {
      version: company.version,
      ...values,
    });
    if (answer.status === 200) company = answer.body!.data;
    return answer;
  };

  // A company page, however it is written, is kept as the page's own address.
  for (const [typed, kept] of [
    [
      'cn.linkedin.com/company/acme-robotics/?trk=x',
      'https://www.linkedin.com/company/acme-robotics',
    ],
    [
      'HTTP://LinkedIn.com:443/Company/%E6%9E%81%E5%85%89#about',
      'https://www.linkedin.com/company/%E6%9E%81%E5%85%89',
    ],
    [
      'www.linkedin.com/school/acme-university',
      'https://www.linkedin.com/school/acme-university',
    ],
  ]) {
    expect((await patch({ linkedin: typed })).status).toBe(200);
    expect(company.linkedin).toBe(kept);
  }
  // A person's profile, or another site, is not a company's LinkedIn.
  for (const linkedin of [
    'https://www.linkedin.com/in/jane-doe',
    'https://acme.test/company/acme',
  ]) {
    const refused = await patch({ linkedin });
    expect(refused.status).toBe(400);
    expect(refused.body!.error.reason).toBe('LINKEDIN_INVALID');
  }
  expect((await patch({ linkedin: '' })).status).toBe(200);
  expect(company.linkedin).toBeNull();

  // The amount and its currency, together; a whole amount, answered with two zero decimals.
  expect(
    (await patch({ annualRevenue: '35000000', currency: 'CNY' })).status,
  ).toBe(200);
  expect(company).toMatchObject({
    annualRevenue: '35000000.00',
    currency: 'CNY',
  });
  expect(
    (await send(lead, 'GET', `/companies/${company.id}`)).body!.data,
  ).toMatchObject({ annualRevenue: '35000000.00', currency: 'CNY' });
  expect(
    (await patch({ annualRevenue: '35000000.5', currency: 'CNY' })).status,
  ).toBe(400);
  expect((await patch({ annualRevenue: 1000.5, currency: 'CNY' })).status).toBe(
    400,
  );
  const noCurrency = await patch({ annualRevenue: 1000, currency: null });
  expect(noCurrency.status).toBe(400);
  expect(noCurrency.body!.error.reason).toBe('CURRENCY_REQUIRED');
  expect((await patch({ annualRevenue: -1, currency: 'USD' })).status).toBe(
    400,
  );
  expect((await patch({ annualRevenue: 1, currency: 'XYZ' })).status).toBe(400);
  // Clearing the amount clears its currency.
  expect((await patch({ annualRevenue: null })).status).toBe(200);
  expect(company).toMatchObject({ annualRevenue: null, currency: null });
});

test('a LinkedIn address with another scheme or a user name before its host is refused', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const company = (
    await send(admin, 'POST', '/companies', {
      name: 'Acme Robotics',
      linkedin: 'https://www.linkedin.com/company/acme-robotics',
      ownerId: admin.user.id,
    })
  ).body!.data;
  for (const linkedin of [
    'ms-word:ofe|u|https://acme.test/x@linkedin.com/company/acme',
    'vscode:payload@linkedin.com/company/acme',
    'smb:share@linkedin.com/company/acme',
    'file://linkedin.com/company/acme',
    'data:text/html,x@linkedin.com/company/acme',
    'javascript:alert(1)//linkedin.com/company/acme',
    'https://user:secret@www.linkedin.com/company/acme',
    'ssh://www.linkedin.com/company/acme',
  ]) {
    for (const refused of [
      await send(admin, 'POST', '/companies', {
        name: 'Refused',
        ownerId: admin.user.id,
        linkedin,
      }),
      await send(admin, 'PATCH', `/companies/${company.id}`, {
        version: company.version,
        linkedin,
      }),
    ]) {
      expect(refused.status).toBe(400);
      expect(refused.body!.error.reason).toBe('LINKEDIN_INVALID');
    }
  }
  // Nothing refused was kept.
  expect(
    (await send(admin, 'GET', `/companies/${company.id}`)).body!.data.linkedin,
  ).toBe('https://www.linkedin.com/company/acme-robotics');
});

test('a company created with all its particulars', async ({ testApp }) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const created = await send(admin, 'POST', '/companies', {
    name: 'Acme Robotics',
    shortName: 'Acme',
    type: 'direct',
    industry: 'software',
    country: 'CN',
    state: 'CN-32',
    city: 'Suzhou',
    address: '328 Xinghu Street',
    website: 'https://acme.test',
    linkedin: 'linkedin.com/company/acme-robotics/?trk=x',
    employees: '51-200',
    annualRevenue: '35000000',
    currency: 'CNY',
    description: 'Robots for warehouses.',
    ownerId: admin.user.id,
  });
  expect(created.status).toBe(201);
  expect(
    (await send(admin, 'GET', `/companies/${created.body!.data.id}`)).body!
      .data,
  ).toMatchObject({
    country: 'CN',
    state: 'CN-32',
    city: 'Suzhou',
    address: '328 Xinghu Street',
    linkedin: 'https://www.linkedin.com/company/acme-robotics',
    employees: '51-200',
    annualRevenue: '35000000.00',
    currency: 'CNY',
    description: 'Robots for warehouses.',
    status: 'active',
  });

  // The same checks as a change: a person's profile, an amount without its currency, an unknown country.
  for (const [values, reason] of [
    [{ linkedin: 'https://www.linkedin.com/in/jane-doe' }, 'LINKEDIN_INVALID'],
    [{ annualRevenue: '1000' }, 'CURRENCY_REQUIRED'],
    [{ country: 'XX' }, 'COUNTRY_INVALID'],
    // A province is one of its country's, by code, and comes with the country.
    [{ country: 'CN', state: 'Jiangsu' }, 'STATE_INVALID'],
    [{ country: 'US', state: 'CN-32' }, 'STATE_INVALID'],
    [{ state: 'CN-32' }, 'STATE_INVALID'],
  ] as const) {
    const refused = await send(admin, 'POST', '/companies', {
      name: 'Refused',
      ownerId: admin.user.id,
      ...values,
    });
    expect(refused.status).toBe(400);
    expect(refused.body!.error.reason).toBe(reason);
  }
});

test("a country's provinces, to choose a company's from", async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const china = await send(admin, 'GET', '/supportSubdivisions?country=CN');
  expect(china.status).toBe(200);
  expect(china.body!.data).toHaveLength(34);
  expect(china.body!.data).toContainEqual({ code: 'CN-32', name: 'Jiangsu' });
  expect(
    (await send(admin, 'GET', '/supportSubdivisions?country=XX')).body!.data,
  ).toEqual([]);
  expect(
    (await send(admin, 'GET', '/supportSubdivisions?country=china')).status,
  ).toBe(400);
});
