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

  // A company page, however it is written, is kept as typed.
  const page = 'cn.linkedin.com/company/acme-robotics/?trk=x';
  expect((await patch({ linkedin: page })).status).toBe(200);
  expect(company.linkedin).toBe(page);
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
