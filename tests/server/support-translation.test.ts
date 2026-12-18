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
  foundCustomerLanguage,
  parseTranslation,
  type TranslationSubject,
} from '../../server/providers/support-agents/translate.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import {
  customerLanguageOf,
  languageName,
  sameLanguage,
} from '../../server/support/languages.js';
import { appendEntry } from '../../server/support/tickets.js';
import { FakeModel } from './fixtures/fake-model.js';

const test = createAppTest({
  createServer: createSupportTestServer,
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
  const newTicket = async (
    title: string,
    description: string,
    contactId: string = contact.id,
  ) => {
    const created = await send(lead, 'POST', '/tickets', {
      title,
      description,
      companyId: company.id,
      contactId,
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
        nextStep: 'off',
        insights: 'off',
        grouping: 'off',
        investigation: 'off',
        ...values,
      },
    });
    expect(saved.status).toBe(200);
  };
  return { admin, lead, agent, nobody, company, newTicket, turn };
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

describe('two languages being the same', () => {
  it('ignores the region, but tells Traditional Chinese from Simplified', () => {
    expect(sameLanguage('en-GB', 'en-US')).toBe(true);
    expect(sameLanguage('zh', 'zh-CN')).toBe(true);
    expect(sameLanguage('zh-TW', 'zh-Hant')).toBe(true);
    expect(sameLanguage('zh-HK', 'zh-TW')).toBe(true);
    expect(sameLanguage('zh-TW', 'zh-CN')).toBe(false);
    expect(sameLanguage('zh-Hant', 'zh')).toBe(false);
  });

  it('names Chinese to a model by its script', () => {
    expect(languageName('zh-TW')).toBe('Traditional Chinese');
    expect(languageName('zh-CN')).toBe('Simplified Chinese');
    expect(languageName('ja-JP')).toBe('Japanese (Japan)');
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
  it('is kept for a message mostly in the language asked for but half in another', () => {
    expect(
      parseTranslation(
        JSON.stringify({
          language: 'de',
          requested: null,
          text: 'Seit dem Update geht nichts. Meine Kollegin sagt: dasselbe bei ihr.',
        }),
        {
          ...subject,
          text: 'Seit dem Update geht nichts. My colleague says: the same for her.',
        },
        'de-DE',
      ),
    ).toEqual({
      language: 'de',
      requested: null,
      title: null,
      text: 'Seit dem Update geht nichts. Meine Kollegin sagt: dasselbe bei ihr.',
    });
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

/**
 * Until nothing of the ticket is on its way: asking for a translation sets its run going at once, so it is waited for
 * rather than drained, which would take the run up a second time.
 */
async function settled(session: Session, ticketId: string): Promise<void> {
  await expect
    .poll(async () => {
      const read = await send(
        session,
        'GET',
        `/tickets/${ticketId}/translations`,
      );
      return (read.body.data as Body[]).some(
        (item) => item.state === 'pending',
      );
    })
    .toBe(false);
}

test('nothing is translated until a colleague asks; what a customer writes in another language is then translated for the team, and the ticket keeps their language', async ({
  app,
  testApp,
  request,
}) => {
  const { agent, nobody, newTicket, turn } = await world(testApp);
  await turn();
  const ticketId = await newTicket(
    'Cannot sign in',
    'The page keeps spinning.\n\n```\nERROR 504 Gateway Timeout\n```',
  );
  const path = `/tickets/${ticketId}/translations`;
  expect((await request(path)).status).toBe(401);
  expect((await send(nobody, 'GET', path)).status).toBe(403);
  const service = app.container.resolve(supportAgentsToken);
  // Nothing queued by itself: no model call until asked. The customer's language is told meanwhile with no model.
  await service.drain(later(1));
  expect(model.requests).toHaveLength(0);
  const before = await send(agent, 'GET', path);
  expect(before.body.data).toEqual([]);
  expect(before.body.meta).toEqual({
    enabled: true,
    teamLanguage: 'zh-CN',
    customerLanguage: 'en-US',
    customerLanguageSource: 'detected',
  });

  // The route sets the run going at once: the model's answer is ready before it is asked.
  model.answer = answer({
    language: 'en',
    requested: null,
    title: '无法登录',
    text: '页面一直转圈。\n\n```\nERROR 504 Gateway Timeout\n```',
  });
  const asked = await send(agent, 'POST', `${path}/ticket`);
  expect(asked.status).toBe(200);
  expect(asked.body.data).toEqual({ sourceKey: 'ticket', state: 'pending' });
  await settled(agent, ticketId);
  // The team's language is the model's to write in, and the customer's words are data.
  const prompt = JSON.stringify(model.requests[0]?.messages);
  expect(prompt).toContain('Chinese');
  expect(prompt).toContain('The page keeps spinning.');
  // The description alone: the title is translated only when asked for by itself.
  expect(prompt).not.toContain('Cannot sign in');

  const ready = await send(agent, 'GET', path);
  expect(ready.body.data).toEqual([
    {
      sourceKey: 'ticket',
      targetLanguage: 'zh-CN',
      runId: expect.any(String),
      trigger: 'person',
      authorizedBy: { id: agent.user.id, name: agent.user.name },
      state: 'ready',
      language: 'en',
      title: null,
      text: '页面一直转圈。\n\n```\nERROR 504 Gateway Timeout\n```',
    },
  ]);
  expect(ready.body.meta).toEqual({
    enabled: true,
    teamLanguage: 'zh-CN',
    customerLanguage: 'en',
    customerLanguageSource: 'detected',
  });

  // A new message is not translated by itself either.
  const ok = await message(app, ticketId, 'OK');
  await service.drain(later(1));
  expect(model.requests).toHaveLength(1);
  // "OK" says nothing of their language; asking to be answered in Japanese does.
  model.answer = answer({ language: null, requested: null, text: null });
  await send(agent, 'POST', `${path}/${ok.id}`);
  await settled(agent, ticketId);
  expect((await send(agent, 'GET', path)).body.meta.customerLanguage).toBe(
    'en',
  );
  const japanese = await message(
    app,
    ticketId,
    'Could you answer in Japanese, please?',
  );
  model.answer = answer({
    language: 'en',
    requested: 'ja',
    text: '可以用日语回复吗？',
  });
  await send(agent, 'POST', `${path}/${japanese.id}`);
  await settled(agent, ticketId);
  const asked2 = await send(agent, 'GET', path);
  expect(asked2.body.meta).toMatchObject({
    customerLanguage: 'ja',
    customerLanguageSource: 'requested',
  });
  expect(asked2.body.data).toHaveLength(3);

  // The title, asked for by itself: only it goes to the model, and it is a piece of its own.
  model.requests.length = 0;
  model.answer = answer({
    language: 'en',
    requested: null,
    title: null,
    text: '无法登录',
  });
  expect((await send(agent, 'POST', `${path}/title`)).status).toBe(200);
  await settled(agent, ticketId);
  const titleAsked = JSON.stringify(model.requests[0]?.messages);
  expect(titleAsked).toContain('Cannot sign in');
  expect(titleAsked).not.toContain('The page keeps spinning.');
  expect((await send(agent, 'GET', path)).body.data).toContainEqual(
    expect.objectContaining({
      sourceKey: 'title',
      state: 'ready',
      targetLanguage: 'zh-CN',
      text: '无法登录',
    }),
  );
});

test('with translating off nothing is translated, and a team working in English is told so', async ({
  testApp,
}) => {
  const { agent, newTicket, turn } = await world(testApp);
  await turn({ translate: 'off' });
  const quiet = await newTicket('Cannot sign in', 'The page keeps spinning.');
  const off = await send(
    agent,
    'POST',
    `/tickets/${quiet}/translations/ticket`,
  );
  expect(off.status).toBe(400);
  expect(off.body.error.reason).toBe('AGENT_OFF');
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
  await send(agent, 'POST', `/tickets/${ticketId}/translations/ticket`);
  await settled(agent, ticketId);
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
  const { agent, lead, newTicket, turn } = await world(testApp);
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
  await send(agent, 'POST', `/tickets/${ticketId}/translations/ticket`);
  await settled(agent, ticketId);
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

test('a message repeating the description, as a mail’s ticket has, takes its translation without asking the model again', async ({
  app,
  testApp,
}) => {
  const { agent, newTicket, turn } = await world(testApp);
  await turn();
  const body = 'The page keeps spinning.';
  const ticketId = await newTicket('Cannot sign in', body);
  const repeat = await message(app, ticketId, body);
  model.answer = answer({
    language: 'en',
    requested: null,
    title: '无法登录',
    text: '页面一直转圈。',
  });
  await send(agent, 'POST', `/tickets/${ticketId}/translations/ticket`);
  await settled(agent, ticketId);
  await send(agent, 'POST', `/tickets/${ticketId}/translations/${repeat.id}`);
  await settled(agent, ticketId);
  expect(model.requests).toHaveLength(1);
  const read = await send(agent, 'GET', `/tickets/${ticketId}/translations`);
  expect(read.body.data.map((item: Body) => [item.state, item.text])).toEqual([
    ['ready', '页面一直转圈。'],
    ['ready', '页面一直转圈。'],
  ]);
});

test('a colleague has a message translated again, its earlier translation standing meanwhile, and into another language when they choose one', async ({
  app,
  testApp,
  request,
}) => {
  const { agent, nobody, newTicket, turn } = await world(testApp);
  await turn();
  const ticketId = await newTicket('Cannot sign in', 'Hello there.');
  const entry = await message(app, ticketId, 'The page keeps spinning.');
  const entryId = String(entry.id);
  const path = `/tickets/${ticketId}/translations/${entryId}`;

  expect((await request(path, { method: 'POST' })).status).toBe(401);
  expect((await send(nobody, 'POST', path)).status).toBe(403);
  expect(
    (
      await send(
        agent,
        'POST',
        `/tickets/${ticketId}/translations/${randomUUID()}`,
      )
    ).body.error.reason,
  ).toBe('MESSAGE_NOT_FOUND');

  model.answer = answer({
    language: 'en',
    requested: null,
    title: null,
    text: '页面一直转圈。',
  });
  expect((await send(agent, 'POST', path)).status).toBe(200);
  await settled(agent, ticketId);
  const list = async () =>
    (await send(agent, 'GET', `/tickets/${ticketId}/translations`)).body
      .data as Body[];
  expect((await list()).map((item) => [item.sourceKey, item.text])).toEqual([
    [entryId, '页面一直转圈。'],
  ]);

  // The route sets the run going at once: the model's next answer is ready before it is asked.
  model.answer = answer({
    language: 'en',
    requested: null,
    title: null,
    text: '页面一直在加载。',
  });
  const asked = await send(agent, 'POST', path);
  expect(asked.status).toBe(200);
  expect(asked.body.data).toEqual({ sourceKey: entryId, state: 'pending' });
  await settled(agent, ticketId);
  await expect.poll(() => model.requests.length).toBe(2);
  await expect
    .poll(async () =>
      (await list()).map((item) => [item.sourceKey, item.state, item.text]),
    )
    .toEqual([[entryId, 'ready', '页面一直在加载。']]);

  // Into another language than the team's, when the colleague chooses one: the model is told it, and the page then
  // lists it beside the team's, each saying which language it is in, for everyone.
  model.answer = answer({
    language: 'en',
    requested: null,
    title: null,
    text: 'La página sigue cargando.',
  });
  expect((await send(agent, 'POST', `${path}?language=es-ES`)).status).toBe(
    200,
  );
  await settled(agent, ticketId);
  await expect.poll(() => model.requests.length).toBe(3);
  expect(
    JSON.stringify(model.requests[2]?.messages ?? model.requests[2]),
  ).toContain('es-ES');
  await expect
    .poll(async () =>
      (await list()).map((item) => [
        item.sourceKey,
        item.state,
        item.targetLanguage,
        item.text,
      ]),
    )
    .toEqual([
      [entryId, 'ready', 'zh-CN', '页面一直在加载。'],
      [entryId, 'ready', 'es-ES', 'La página sigue cargando.'],
    ]);
  expect(
    (await send(agent, 'POST', `${path}?language=not%20a%20tag`)).status,
  ).toBe(400);

  await turn({ translate: 'off' });
  const off = await send(agent, 'POST', path);
  expect(off.status).toBe(400);
  expect(off.body.error.reason).toBe('AGENT_OFF');
});

test('a reply is translated into the customer’s language for its writer to check, and keeps what they wrote for the team', async ({
  app,
  testApp,
  request,
}) => {
  const { agent, nobody, newTicket, turn } = await world(testApp);
  await turn();
  const ticketId = await newTicket(
    'Cannot sign in',
    'The page keeps spinning.',
  );
  const service = app.container.resolve(supportAgentsToken);

  // A colleague chooses Japanese over what was found, and a message after that does not change it.
  const languagePath = `/tickets/${ticketId}/customerLanguage`;
  expect((await request(languagePath, { method: 'PUT' })).status).toBe(401);
  expect(
    (await send(nobody, 'PUT', languagePath, { language: 'ja' })).status,
  ).toBe(403);
  const chosen = await send(agent, 'PUT', languagePath, { language: 'ja' });
  expect(chosen.status).toBe(200);
  expect(chosen.body.data).toEqual({
    customerLanguage: 'ja',
    customerLanguageSource: 'person',
  });
  await message(app, ticketId, 'Still spinning.');
  await service.drain(later(1));
  const meta = async () =>
    (await send(agent, 'GET', `/tickets/${ticketId}/translations`)).body.meta;
  // The reply box still starts from what the customer's messages say: with nothing translated, told with no model, from
  // the description when the latest message is too short to tell.
  expect(await meta()).toMatchObject({
    customerLanguage: 'en-US',
    customerLanguageSource: 'detected',
  });

  // The reply, translated while they wait, on their word.
  const translatePath = `/tickets/${ticketId}/replyTranslation`;
  expect(
    (
      await send(nobody, 'POST', translatePath, {
        text: '已经修复了。',
        language: 'ja',
      })
    ).status,
  ).toBe(403);
  model.requests.length = 0;
  model.answer = { text: JSON.stringify({ text: '修正しました。' }) };
  const translated = await send(agent, 'POST', translatePath, {
    text: '已经修复了。',
    language: 'ja',
  });
  expect(translated.status).toBe(200);
  expect(translated.body.data.text).toBe('修正しました。');
  expect(JSON.stringify(model.requests[0]?.messages)).toContain('Japanese');
  const run = await app.container
    .resolve(databaseManagerToken)
    .connection()
    .query.selectFrom('supportAgentRuns')
    .selectAll()
    .where('id', '=', translated.body.data.runId)
    .executeTakeFirst();
  expect(run).toMatchObject({
    capability: 'translateReply',
    status: 'succeeded',
    authorizedById: agent.user.id,
  });
  // It keeps the language it put the reply into, which its run in the list says.
  expect(JSON.parse(String(run!.result))).toEqual({
    text: '修正しました。',
    target: 'ja',
  });

  // Sent with what was written, which the team sees and the timeline keeps.
  const sent = await send(agent, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '修正しました。',
    original: { content: '已经修复了。', language: 'zh-CN' },
  });
  expect(sent.status).toBe(201);
  const entries = (await send(agent, 'GET', `/tickets/${ticketId}/entries`))
    .body.data as Body[];
  expect(entries.find((entry) => entry.type === 'reply')).toMatchObject({
    content: '修正しました。',
    original: { content: '已经修复了。', language: 'zh-CN' },
  });
  // One whose words did not tell their language is kept with none, not with a guess.
  const unknown = await send(agent, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'Done.',
    original: { content: 'OK', language: null },
  });
  expect(unknown.status).toBe(201);
  const after = (await send(agent, 'GET', `/tickets/${ticketId}/entries`)).body
    .data as Body[];
  expect(after.find((entry) => entry.content === 'Done.')).toMatchObject({
    original: { content: 'OK', language: null },
  });

  // Cleared, the language is what the customer's translated messages say again: none, nothing having been translated,
  // and the reply box tells it from their words.
  const cleared = await send(agent, 'PUT', languagePath, { language: null });
  expect(cleared.body.data).toEqual({
    customerLanguage: null,
    customerLanguageSource: null,
  });
  expect(await meta()).toMatchObject({ customerLanguage: 'en-US' });

  // A model that answers nothing is a failure the writer is told of, recorded on the run.
  model.answer = { text: 'no json here' };
  const failed = await send(agent, 'POST', translatePath, {
    text: '再试一次。',
    language: 'ja',
  });
  expect(failed.status).toBe(503);
  expect(failed.body.error.reason).toBe('TRANSLATION_FAILED');
});

test('what the agents wrote is translated for a colleague to read, kept for the next who asks, and again on asking', async ({
  app,
  testApp,
  request,
}) => {
  const { agent, nobody, newTicket, turn } = await world(testApp);
  await turn();
  const ticketId = await newTicket(
    'Cannot sign in',
    'The page keeps spinning.',
  );
  const path = `/tickets/${ticketId}/textTranslations`;
  const body = { text: 'Please clear the browser cache.', language: 'zh-CN' };
  expect(
    (
      await request(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
    ).status,
  ).toBe(401);
  expect((await send(nobody, 'POST', path, body)).status).toBe(403);

  model.requests.length = 0;
  model.answer = { text: JSON.stringify({ text: '请清除浏览器缓存。' }) };
  const first = await send(agent, 'POST', path, body);
  expect(first.status).toBe(200);
  expect(first.body.data).toMatchObject({
    text: '请清除浏览器缓存。',
    kept: false,
  });
  expect(model.requests).toHaveLength(1);
  // Asked again for the same words and language: read as kept, with no model call.
  const second = await send(agent, 'POST', path, body);
  expect(second.body.data).toEqual({
    runId: first.body.data.runId,
    text: '请清除浏览器缓存。',
    kept: true,
  });
  expect(model.requests).toHaveLength(1);
  // Translate again asks once more, and that one is kept from then on.
  model.answer = { text: JSON.stringify({ text: '请先清除浏览器缓存。' }) };
  const again = await send(agent, 'POST', path, { ...body, again: true });
  expect(again.body.data).toMatchObject({
    text: '请先清除浏览器缓存。',
    kept: false,
  });
  expect(model.requests).toHaveLength(2);
  expect((await send(agent, 'POST', path, body)).body.data.text).toBe(
    '请先清除浏览器缓存。',
  );
  // Given back as it was: already in that language, so nothing is kept for it.
  model.answer = { text: JSON.stringify({ text: body.text }) };
  const same = await send(agent, 'POST', path, { ...body, language: 'en' });
  expect(same.body.data).toMatchObject({ unchanged: true, kept: false });
  // Which words are kept in which language, by their hash, for the page to mark.
  const { createHash } = await import('node:crypto');
  const kept = await send(agent, 'GET', path);
  expect(kept.status).toBe(200);
  expect(kept.body.data).toEqual([
    {
      textHash: createHash('sha256').update(body.text).digest('hex'),
      targetLanguage: 'zh-CN',
    },
  ]);
  expect((await send(nobody, 'GET', path)).status).toBe(403);
  // Gone with its ticket.
  const db = app.container.resolve(databaseManagerToken).connection();
  expect(
    await db.query
      .selectFrom('supportTextTranslations')
      .select('id')
      .where('ticketId', '=', ticketId)
      .execute(),
  ).toHaveLength(1);
});

test('with translating off a reply is not translated', async ({ testApp }) => {
  const { agent, newTicket, turn } = await world(testApp);
  await turn({ translate: 'off' });
  const ticketId = await newTicket(
    'Cannot sign in',
    'The page keeps spinning.',
  );
  const refused = await send(
    agent,
    'POST',
    `/tickets/${ticketId}/replyTranslation`,
    { text: '已经修复了。', language: 'en' },
  );
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('AGENT_OFF');
});

test('a new ticket’s acknowledgement goes in the language its customer reads, told locally first and asked of the model only when it cannot be; nothing is translated', async ({
  app,
  testApp,
}) => {
  const { agent, lead, company, newTicket, turn } = await world(testApp);
  await turn();
  const ticketId = await newTicket(
    'Cannot sign in',
    'Hi, the sign-in page keeps spinning.',
  );
  const service = app.container.resolve(supportAgentsToken);
  const runs = (id: string) =>
    app.container
      .resolve(databaseManagerToken)
      .connection()
      .query.selectFrom('supportAgentRuns')
      .select(['status', 'failureCode'])
      .where('ticketId', '=', id)
      .where('capability', '=', 'translateAck')
      .orderBy('id')
      .execute();

  // Words plainly in one language say it with no model and no run.
  model.requests.length = 0;
  expect(await service.acknowledgementLanguage(ticketId)).toBe('en-US');
  expect(
    await service.acknowledgementLanguage(
      await newTicket('ログイン', 'ログインできません。'),
    ),
  ).toBe('ja-JP');
  expect(model.requests).toEqual([]);
  expect(await runs(ticketId)).toEqual([]);

  // Too few words to tell: found in what the customer wrote, and only that is asked.
  const short = await newTicket('Login', 'Help!');
  model.answer = { text: JSON.stringify({ language: 'en' }) };
  expect(await service.acknowledgementLanguage(short)).toBe('en');
  const asked = JSON.stringify(model.requests[0]?.messages);
  expect(asked).toContain('Help!');
  expect(asked).not.toContain('acknowledgement');

  // Once the ticket knows it, that language, without asking.
  await send(agent, 'PUT', `/tickets/${ticketId}/customerLanguage`, {
    language: 'ja',
  });
  model.requests.length = 0;
  expect(await service.acknowledgementLanguage(ticketId)).toBe('ja');
  expect(model.requests).toEqual([]);

  // Too few words, from someone whose earlier ticket knows their language: that one, without asking.
  model.requests.length = 0;
  expect(
    await service.acknowledgementLanguage(await newTicket('Export', 'Fails.')),
  ).toBe('ja');
  expect(model.requests).toEqual([]);

  // A model that answers nothing gives none, the run saying why: someone new, with no earlier ticket.
  const stranger = (
    await send(lead, 'POST', '/contacts', {
      name: 'New Person',
      companyId: company.id,
    })
  ).body.data;
  const other = await newTicket('Export', 'Fails.', String(stranger.id));
  model.answer = { text: 'no json' };
  expect(await service.acknowledgementLanguage(other)).toBeNull();
  expect(await runs(other)).toEqual([
    { status: 'failed', failureCode: 'invalidOutput' },
  ]);

  // With translating off nothing is asked.
  await turn({ translate: 'off' });
  model.requests.length = 0;
  expect(
    await service.acknowledgementLanguage(
      await newTicket('Again', 'Hi.', String(stranger.id)),
    ),
  ).toBeNull();
  expect(model.requests).toEqual([]);
});

test('an acknowledgement a person changed is translated into the other languages for them to check, by who may change it', async ({
  testApp,
  request,
}) => {
  const { admin, agent, turn } = await world(testApp);
  const body = {
    kind: 'mail',
    language: 'en-US',
    text: 'Thanks, ticket #{{number}} is open.',
  };
  const path = '/supportAcknowledgements/translate';
  expect((await request(path, { method: 'POST' })).status).toBe(401);
  expect((await send(agent, 'POST', path, body)).status).toBe(403);

  // The agents off: nothing to translate with.
  await turn({ enabled: false });
  const off = await send(admin, 'POST', path, body);
  expect(off.status).toBe(400);
  expect(off.body.error.reason).toBe('AGENT_OFF');

  await turn();
  model.requests.length = 0;
  model.answer = {
    text: JSON.stringify({ text: 'Merci, ticket #{{number}}.' }),
  };
  const translated = await send(admin, 'POST', path, body);
  expect(translated.status).toBe(200);
  // Each of the other eleven, on its own; the one it is from is left as it is.
  expect(model.requests).toHaveLength(11);
  expect(Object.keys(translated.body.data.texts).sort()).toEqual(
    [
      'zh-CN',
      'zh-TW',
      'ja-JP',
      'es-ES',
      'pt-BR',
      'fr-FR',
      'de-DE',
      'vi-VN',
      'id-ID',
      'ko-KR',
      'ru-RU',
    ].sort(),
  );
  expect(translated.body.data.failed).toEqual([]);

  // A translation that loses the ticket's number is none.
  model.answer = { text: JSON.stringify({ text: 'Merci.' }) };
  const lost = await send(admin, 'POST', path, body);
  expect(lost.body.data.texts).toEqual({});
  expect(lost.body.data.failed).toHaveLength(11);
});

test('reply language follows customer turns even when the title is translated last', async ({
  connection,
}) => {
  const ticketId = randomUUID();
  const add = (
    id: string,
    sourceKey: string,
    language: string,
    targetLanguage = 'en',
    requested: string | null = null,
  ) =>
    connection.query
      .insertInto('supportTranslations')
      .values({
        id,
        sourceKey,
        ticketId,
        language,
        targetLanguage,
        requested,
        createdAt: new Date(),
      })
      .execute();
  const language = () => foundCustomerLanguage(connection, ticketId);
  await add('09', 'title', 'de');
  expect((await language()).customerLanguage).toBe('de');
  await add('01', 'ticket', 'fr');
  expect((await language()).customerLanguage).toBe('fr');
  await add('05', '002', 'ja');
  await add('02', '001', 'fr');
  // The older translation of the latest reply may be returned last without an explicit ordering.
  await add('03', '002', 'es', 'zh-CN');
  expect(await language()).toEqual({
    customerLanguage: 'ja',
    customerLanguageSource: 'detected',
  });
  await add('07', '003', 'ja', 'en', 'it');
  expect(await language()).toEqual({
    customerLanguage: 'it',
    customerLanguageSource: 'requested',
  });
});
