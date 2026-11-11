import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { supportAgentsToken } from '../../server/providers/support-agents.js';
import {
  parseTranslation,
  type TranslationSubject,
} from '../../server/providers/support-agents/translate.js';
import { createStandaloneServer } from '../../server/standalone.js';
import { customerLanguageOf } from '../../server/support/languages.js';
import { appendEntry } from '../../server/support/tickets.js';
import { FakeModel } from './fixtures/fake-model.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    secrets: {
      keys: [
        {
          version: 1,
          key: 'c9f1a7e24b6d08f35e12ab7c4d9036e1f8a2c5b7d3e60f19a4c8b2e7d1f05a36',
        },
      ],
    },
  },
});

type TestApp = Parameters<typeof signIn>[0];
type Session = Awaited<ReturnType<typeof signIn>>;
type Body = Record<string, any>;

const model = new FakeModel();
beforeAll(() => model.start());
afterAll(() => model.stop());
beforeEach(() => {
  model.requests.length = 0;
  model.script = [];
});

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

let worlds = 0;

async function person(
  testApp: TestApp,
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

async function world(testApp: TestApp) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `tlead${n}`, [
    'support-supervisor',
  ]);
  const agent = await person(testApp, admin, `tagent${n}`, ['support-agent']);
  const nobody = await person(testApp, admin, `tnobody${n}`, []);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `Acme ${n}`,
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: 'Jane Doe',
      companyId: company.id,
    })
  ).body.data;
  const service = (
    await send(admin, 'POST', '/agents/services', {
      title: `Fake ${n}`,
      provider: 'openai-compatible',
      baseUrl: model.baseUrl,
      apiKey: 'test-key',
      models: [{ value: 'fake-chat', kind: 'chat' }],
    })
  ).body.data;
  const newTicket = async (title: string, description: string) => {
    const created = await send(lead, 'POST', '/tickets', {
      title,
      description,
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    });
    expect(created.status).toBe(201);
    return String(created.body.data.ticket?.id ?? created.body.data.id);
  };
  // Translation alone, so the model answers only it.
  const turn = async (values: Record<string, unknown> = {}) => {
    const current = await send(lead, 'GET', '/supportSettings/agent');
    const saved = await send(lead, 'PUT', '/supportSettings/agent', {
      version: current.body.data.version,
      values: {
        enabled: true,
        model: { modelService: service.name, model: 'fake-chat' },
        triage: 'off',
        summary: 'off',
        nextStep: 'off',
        insights: 'off',
        grouping: 'off',
        followUp: 'off',
        ...values,
      },
    });
    expect(saved.status).toBe(200);
  };
  return { lead, agent, nobody, newTicket, turn };
}

const answer = (value: Record<string, unknown>) => ({
  text: JSON.stringify(value),
});

/** Past any retry's wait. */
const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);

const message = (app: any, ticketId: string, content: string) =>
  appendEntry(app.container.resolve(databaseManagerToken).connection(), {
    ticketId,
    at: new Date(),
    type: 'customerMessage',
    actorType: 'customer',
    actorId: null,
    content,
    customerVisible: true,
  });

describe('the language to answer a customer in', () => {
  it('follows their latest message with words of their own', () => {
    expect(customerLanguageOf([])).toBeNull();
    expect(
      customerLanguageOf([
        { language: 'zh-CN', requested: null },
        { language: 'en', requested: null },
      ]),
    ).toEqual({ language: 'en', source: 'detected' });
    // "OK" or a log alone changes nothing.
    expect(
      customerLanguageOf([
        { language: 'en', requested: null },
        { language: null, requested: null },
      ]),
    ).toEqual({ language: 'en', source: 'detected' });
  });

  it('follows a language they have settled on, two messages in a row, after switching', () => {
    expect(
      customerLanguageOf([
        { language: 'en', requested: null },
        { language: 'ja', requested: null },
        { language: 'zh-CN', requested: null },
        { language: 'zh-CN', requested: null },
      ]),
    ).toEqual({ language: 'zh-CN', source: 'detected' });
  });

  it('keeps the first language while their latest messages switch back and forth', () => {
    expect(
      customerLanguageOf([
        { language: 'ja', requested: null },
        { language: 'en', requested: null },
        { language: 'ja', requested: null },
        { language: 'en', requested: null },
      ]),
    ).toEqual({ language: 'ja', source: 'detected' });
  });

  it('holds a language they asked for until they ask for another', () => {
    expect(
      customerLanguageOf([
        { language: 'zh-CN', requested: 'en' },
        { language: 'zh-CN', requested: null },
      ]),
    ).toEqual({ language: 'en', source: 'requested' });
  });
});

describe('a model’s translation', () => {
  const subject: TranslationSubject = {
    ticketId: 't',
    sourceKey: 'e',
    title: null,
    text: 'Hello',
  };
  it('is dropped for words already in the team’s language', () => {
    expect(
      parseTranslation(
        JSON.stringify({ language: 'zh', requested: null, text: '你好' }),
        { ...subject, text: '你好' },
        'zh-CN',
      ),
    ).toEqual({ language: 'zh', requested: null, title: null, text: null });
  });
  it('is asked for again when it is missing', () => {
    expect(() =>
      parseTranslation(
        JSON.stringify({ language: 'en', requested: null, text: null }),
        subject,
        'zh-CN',
      ),
    ).toThrow();
  });
});

test('what a customer writes in another language is translated for the team, and the ticket keeps their language', async ({
  app,
  testApp,
  request,
}) => {
  const { lead, agent, nobody, newTicket, turn } = await world(testApp);
  await turn();
  const ticketId = await newTicket(
    'Cannot sign in',
    'The page keeps spinning.\n\n```\nERROR 504 Gateway Timeout\n```',
  );
  const path = `/tickets/${ticketId}/translations`;
  expect((await request(path)).status).toBe(401);
  expect((await send(nobody, 'GET', path)).status).toBe(403);
  // On its way until the run is done.
  const waiting = await send(agent, 'GET', path);
  expect(waiting.status).toBe(200);
  expect(waiting.body.data).toEqual([
    {
      sourceKey: 'ticket',
      state: 'pending',
      language: null,
      title: null,
      text: null,
    },
  ]);

  model.answer = answer({
    language: 'en',
    requested: null,
    title: '无法登录',
    text: '页面一直转圈。\n\n```\nERROR 504 Gateway Timeout\n```',
  });
  const service = app.container.resolve(supportAgentsToken);
  await service.drain(later(1));
  // The team's language is the model's to write in, and the customer's words are data.
  const asked = JSON.stringify(model.requests[0]?.messages);
  expect(asked).toContain('Chinese');
  expect(asked).toContain('The page keeps spinning.');

  const ready = await send(agent, 'GET', path);
  expect(ready.body.data).toEqual([
    {
      sourceKey: 'ticket',
      state: 'ready',
      language: 'en',
      title: '无法登录',
      text: '页面一直转圈。\n\n```\nERROR 504 Gateway Timeout\n```',
    },
  ]);
  expect(ready.body.meta).toEqual({
    enabled: true,
    teamLanguage: 'zh-CN',
    customerLanguage: 'en',
    customerLanguageSource: 'detected',
  });

  // "OK" says nothing of their language; asking to be answered in Japanese does.
  await message(app, ticketId, 'OK');
  model.answer = answer({ language: null, requested: null, text: null });
  await service.drain(later(1));
  expect((await send(agent, 'GET', path)).body.meta.customerLanguage).toBe(
    'en',
  );
  await message(app, ticketId, 'Could you answer in Japanese, please?');
  model.answer = answer({
    language: 'en',
    requested: 'ja',
    text: '可以用日语回复吗？',
  });
  await service.drain(later(1));
  const asked2 = await send(agent, 'GET', path);
  expect(asked2.body.meta).toMatchObject({
    customerLanguage: 'ja',
    customerLanguageSource: 'requested',
  });
  expect(asked2.body.data).toHaveLength(3);

  // A run's result shows on the runs page.
  const runs = await send(lead, 'GET', '/supportAgentRuns');
  expect(
    runs.body.data.find(
      (run: Body) =>
        run.capability === 'translate' && run.result?.requested === 'ja',
    )?.result,
  ).toEqual({
    language: 'en',
    requested: 'ja',
    text: '可以用日语回复吗？',
  });
});

test('with translating off nothing is queued, and a team working in English is told so', async ({
  app,
  testApp,
}) => {
  const { agent, newTicket, turn } = await world(testApp);
  await turn({ translate: 'off' });
  const quiet = await newTicket('Cannot sign in', 'The page keeps spinning.');
  const runs = () =>
    app.container
      .resolve(databaseManagerToken)
      .connection()
      .query.selectFrom('supportAgentRuns')
      .select('capability')
      .where('capability', '=', 'translate')
      .where('ticketId', '=', quiet)
      .execute();
  expect(await runs()).toEqual([]);
  expect(
    (await send(agent, 'GET', `/tickets/${quiet}/translations`)).body.meta
      .enabled,
  ).toBe(false);

  await turn({ translate: 'on', workingLanguage: 'en' });
  const ticketId = await newTicket('无法登录', '页面一直转圈。');
  model.answer = answer({
    language: 'zh-CN',
    requested: null,
    title: 'Cannot sign in',
    text: 'The page keeps spinning.',
  });
  await app.container.resolve(supportAgentsToken).drain(later(1));
  expect(JSON.stringify(model.requests[0]?.messages)).toContain('English');
  const read = await send(agent, 'GET', `/tickets/${ticketId}/translations`);
  expect(read.body.data[0]).toMatchObject({
    state: 'ready',
    language: 'zh-CN',
    text: 'The page keeps spinning.',
  });
  expect(read.body.meta.teamLanguage).toBe('en');
});

test('translations go with their ticket', async ({ app, testApp }) => {
  const { lead, newTicket, turn } = await world(testApp);
  await turn();
  const ticketId = await newTicket(
    'Cannot sign in',
    'The page keeps spinning.',
  );
  model.answer = answer({
    language: 'en',
    requested: null,
    title: '无法登录',
    text: '页面一直转圈。',
  });
  await app.container.resolve(supportAgentsToken).drain(later(1));
  const rows = () =>
    app.container
      .resolve(databaseManagerToken)
      .connection()
      .query.selectFrom('supportTranslations')
      .select('id')
      .where('ticketId', '=', ticketId)
      .execute();
  expect(await rows()).toHaveLength(1);
  expect((await send(lead, 'DELETE', `/tickets/${ticketId}`)).status).toBe(204);
  expect(await rows()).toEqual([]);
});

test('a message repeating the description, as a mail’s ticket has, takes its translation without asking again', async ({
  app,
  testApp,
}) => {
  const { agent, newTicket, turn } = await world(testApp);
  await turn();
  const body = 'The page keeps spinning.';
  const ticketId = await newTicket('Cannot sign in', body);
  await message(app, ticketId, body);
  model.answer = answer({
    language: 'en',
    requested: null,
    title: '无法登录',
    text: '页面一直转圈。',
  });
  await app.container.resolve(supportAgentsToken).drain(later(1));
  expect(model.requests).toHaveLength(1);
  const read = await send(agent, 'GET', `/tickets/${ticketId}/translations`);
  expect(read.body.data.map((item: Body) => [item.state, item.text])).toEqual([
    ['ready', '页面一直转圈。'],
    ['ready', '页面一直转圈。'],
  ]);
});
