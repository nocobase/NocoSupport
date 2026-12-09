import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect, vi } from 'vitest';

import { asksForAPerson } from '../../server/providers/support-agents/draft.js';
import { createStandaloneServer } from '../../server/standalone.js';
import enUS from '../../server/support/demo/content/en-US.js';
import type { DemoTicket } from '../../server/support/demo/content/types.js';
import zhCN from '../../server/support/demo/content/zh-CN.js';
import { readSetting } from '../../server/support/settings.js';

vi.setConfig({ testTimeout: 180_000 });

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    foundation: { scanOnStart: false },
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

const CJK = /[぀-ヿ㐀-鿿가-힯]/u;
/** A customer who writes another language than the team's: what they wrote and its translations keep their scripts. */
const foreign = (ticket: DemoTicket) =>
  Boolean(ticket.language && ticket.language !== 'en-US');

function* strings(value: unknown, path: string): Generator<[string, string]> {
  if (typeof value === 'string') yield [path, value];
  else if (Array.isArray(value))
    for (const [index, item] of value.entries())
      yield* strings(item, `${path}[${index}]`);
  else if (value && typeof value === 'object')
    for (const [key, item] of Object.entries(value))
      yield* strings(item, `${path}.${key}`);
}

const lastCustomerWords = (ticket: DemoTicket) =>
  [
    ticket.description,
    ...(ticket.steps ?? [])
      .filter((step) => step.kind === 'customer')
      .map((step) => ('translation' in step && step.translation) || step.text),
  ].at(-1)!;

test('the English dataset tells the Chinese one’s story in English', () => {
  expect(enUS.language).toBe('en-US');
  expect(enUS.tickets.map((t) => t.key)).toEqual(
    zhCN.tickets.map((t) => t.key),
  );
  expect(enUS.tasks.map((t) => t.key)).toEqual(zhCN.tasks.map((t) => t.key));
  for (const [index, ticket] of enUS.tickets.entries()) {
    const zh = zhCN.tickets[index]!;
    expect(ticket.createdHoursAgo).toBe(zh.createdHoursAgo);
    expect((ticket.steps ?? []).map((step) => [step.kind, step.at])).toEqual(
      (zh.steps ?? []).map((step) => [step.kind, step.at]),
    );
  }
  // Every person and company is named in English.
  for (const named of [
    ...enUS.staff,
    ...enUS.contacts,
    ...enUS.companies,
    ...enUS.services,
    ...enUS.tags,
  ])
    expect(JSON.stringify(named)).not.toMatch(CJK);
  expect(enUS.companies.filter((c) => c.state.startsWith('CN-'))).toEqual([]);
  // Chinese, Japanese or Korean only in what a customer writing another language wrote or was sent, and its
  // translations for a colleague.
  for (const ticket of enUS.tickets) {
    for (const [path, text] of strings(ticket, ticket.key)) {
      if (!CJK.test(text)) continue;
      expect({
        path,
        allowed:
          foreign(ticket) &&
          /^\w+\.(title|description|translatedInto\..*|steps\[\d+\]\.(text|translatedInto\..*))$/u.test(
            path,
          ),
      }).toEqual({ path, allowed: true });
    }
  }
  for (const [path, text] of strings({ ...enUS, tickets: [] }, 'content'))
    expect({ path, chinese: CJK.test(text) }).toEqual({ path, chinese: false });
  // The customers who wrote English in the Chinese dataset write Chinese here, with the team's English beside it, but
  // for the one heading All tickets, who writes English as the list should open in it;
  // the others writing another language keep theirs, translated into English for the team and Chinese for a colleague.
  for (const ticket of enUS.tickets.filter(foreign)) {
    expect(ticket.translation?.title).not.toMatch(CJK);
    expect(ticket.translation?.text).not.toMatch(CJK);
    if (ticket.language === 'zh-CN') expect(ticket.title).toMatch(CJK);
    else expect(Object.keys(ticket.translatedInto ?? {})).toContain('zh-CN');
  }
  // Only the story's customer asking for a person reads as one.
  expect(
    enUS.tickets
      .filter((ticket) =>
        asksForAPerson(
          JSON.stringify({
            conversation: [
              { from: 'customerMessage', text: lastCustomerWords(ticket) },
            ],
          }),
        ),
      )
      .map((ticket) => ticket.key),
  ).toEqual(['scheduleTwiceYuelai']);
});

test('imports the English dataset with English as the team’s language, and removes it', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const send = async (method: string, path: string, body?: unknown) => {
    const response = await admin.fetch(path, {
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
      body: (text ? JSON.parse(text) : undefined) as Record<string, any>,
    };
  };
  const settle = (from: string) =>
    vi.waitFor(
      async () => {
        const state = (await send('GET', '/demoData')).body.data;
        expect(state.status).not.toBe(from);
        return state;
      },
      { timeout: 150_000, interval: 500 },
    );
  expect(
    (await send('POST', '/demoData/import', { language: 'en-US' })).status,
  ).toBe(202);
  expect(await settle('importing')).toMatchObject({
    status: 'present',
    language: 'en-US',
  });
  const connection = app.container.resolve(databaseManagerToken).connection();
  const query = connection.query;
  expect((await readSetting(connection, 'agent')).values.workingLanguage).toBe(
    'en-US',
  );
  const tickets = await query
    .selectFrom('tickets')
    .select(['id', 'title'])
    .execute();
  expect(tickets.length).toBe(enUS.tickets.length);
  expect(new Set(tickets.map((t) => t.title))).toEqual(
    new Set(enUS.tickets.map((t) => t.title)),
  );
  // The customers are overseas: each company's country is its subdivision's, its revenue in that country's currency.
  expect(
    await query
      .selectFrom('companies')
      .select(['country', 'currency'])
      .where('shortName', 'in', ['Ironbridge Precision', 'Starriver Retail'])
      .orderBy('country')
      .execute(),
  ).toEqual([
    { country: 'GB', currency: 'GBP' },
    { country: 'US', currency: 'USD' },
  ]);
  const staff = await query
    .selectFrom('user')
    .select('name')
    .where(
      'username',
      'in',
      enUS.staff.map((s) => s.username),
    )
    .execute();
  expect(staff.map((s) => s.name).sort()).toEqual(
    enUS.staff.map((s) => s.name).sort(),
  );
  // The team reads a foreign customer's title in English.
  const japanese = enUS.tickets.find((t) => t.key === 'japaneseExport')!;
  const japaneseId = tickets.find((t) => t.title === japanese.title)!.id;
  const titles = await query
    .selectFrom('supportTranslations')
    .select(['targetLanguage', 'text'])
    .where('ticketId', '=', japaneseId)
    .where('sourceKey', '=', 'title')
    .execute();
  expect(titles).toContainEqual({
    targetLanguage: 'en-US',
    text: japanese.translation!.title,
  });
  expect(titles.map((t) => t.targetLanguage)).toContain('zh-CN');

  expect((await send('POST', '/demoData/clear', {})).status).toBe(202);
  expect((await settle('removing')).status).toBe('none');
  expect(await query.selectFrom('tickets').select('id').execute()).toEqual([]);
});
