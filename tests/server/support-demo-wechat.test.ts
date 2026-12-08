import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect, vi } from 'vitest';

import { supportDemoToken } from '../../server/providers/demo.js';
import { wechatToken } from '@nocobase/app-plugin-wechat/server';

import { supportWechatToken } from '../../server/providers/support-wechat.js';
import {
  DEMO_WECHAT_CORP_ID,
  DEMO_WECHAT_KF_ID,
  DEMO_WECHAT_SECRET,
  DemoWechatGateway,
} from '../../server/providers/support-wechat/demo-gateway.js';
import { knowledgeSourcesRuntime } from '../../server/providers/support-knowledge-sources.js';
import { FetchRefused } from '../../server/support/knowledge-sources/fetch.js';
import { createStandaloneServer } from '../../server/standalone.js';
import zhCN from '../../server/support/demo/content/zh-CN.js';

// Without sample data: the dataset brings the services it needs and must not rely on the example catalog.
const test = createAppTest({
  createServer: createStandaloneServer,
  scope: 'test',
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    // Master keys, so the demo's connection can be sealed as a real one is.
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

// The dataset adds the vendor's documentation as a document source and starts syncing it: here no site is read, the
// sync failing at once rather than reaching the network.
beforeAll(() => {
  knowledgeSourcesRuntime.fetcher = {
    text: () => Promise.reject(new FetchRefused('FETCH_FAILED')),
  };
  knowledgeSourcesRuntime.pauseMs = 0;
});
afterAll(() => {
  knowledgeSourcesRuntime.fetcher = null;
  knowledgeSourcesRuntime.pauseMs = null;
});

type Session = Awaited<ReturnType<typeof signIn>>;
type Body = Record<string, any>;

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
  key: string = `${Date.now()}.${randomUUID()}`,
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

// Keep the real import/removal services and schema, with just this channel's story.
// The full-dataset suite checks the complete dataset; these regressions do not repeat its unrelated records.
vi.mock('../../server/support/demo/content/index.js', async (original) => {
  const actual =
    await original<
      typeof import('../../server/support/demo/content/index.js')
    >();
  const content = actual.demoContent['zh-CN'];
  const tickets = content.tickets.filter((t) => t.source === 'wechat');
  const companies = new Set(tickets.map((t) => t.company));
  return {
    ...actual,
    demoContent: {
      'zh-CN': {
        ...content,
        companies: content.companies.filter((c) => companies.has(c.key)),
        contacts: content.contacts.filter((c) => companies.has(c.company)),
        terms: content.terms.filter((t) => companies.has(t.company)),
        tickets,
        imGroups: content.imGroups.filter((g) => g.provider === 'wechat'),
        tasks: [],
        approvals: [],
        articles: [],
        sources: [],
        mails: [],
        formRequests: [],
      },
    },
  };
});

// The demo's clients answer locally: anything sent beyond this machine is refused and noted, and the test expects none.
const reached: string[] = [];
const realFetch = globalThis.fetch;
beforeAll(() => {
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      reached.push(url.href);
      return Promise.reject(new Error(`Offline: ${url.href}`));
    }
    return realFetch(input, init);
  });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

test('imports the WeCom demo connection, its conversations and tickets without reaching WeCom, then removes them', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const demo = app.container.resolve(supportDemoToken);
  const query = () =>
    app.container.resolve(databaseManagerToken).connection().query;
  const imported = async () => {
    expect(
      (await send(admin, 'POST', '/demoData/import', { language: 'zh-CN' }))
        .status,
    ).toBe(202);
    await demo.idle();
    expect((await send(admin, 'GET', '/demoData')).body.data).toMatchObject({
      status: 'present',
      error: null,
    });
  };
  const cleared = async () => {
    expect((await send(admin, 'POST', '/demoData/clear', {})).status).toBe(202);
    await demo.idle();
    expect((await send(admin, 'GET', '/demoData')).body.data).toMatchObject({
      status: 'none',
      error: null,
    });
  };
  await imported();
  expect((await send(admin, 'GET', '/supportWechat')).body.data).toMatchObject({
    configured: true,
    enabled: true,
    corpId: DEMO_WECHAT_CORP_ID,
    lastCallbackAt: expect.any(String),
    connection: { state: 'connected' },
  });
  expect(
    app.container.resolve(wechatToken).gatewayFor({
      connectionId: null,
      corpId: DEMO_WECHAT_CORP_ID,
      appSecret: DEMO_WECHAT_SECRET,
    }),
  ).toBeInstanceOf(DemoWechatGateway);
  expect(
    (await send(admin, 'GET', '/supportWechat/accounts')).body.data,
  ).toEqual([{ openKfId: DEMO_WECHAT_KF_ID, name: zhCN.wechat.botName }]);
  // Each customer's conversation shows on WeCom's page, bound to their company.
  const groups = (await send(admin, 'GET', '/supportWechat/groups')).body
    .data as Body[];
  expect(groups).toHaveLength(3);
  // A customer who is no contact yet waits, unbound, with what they wrote.
  expect(
    groups.find(
      (g) => g.name === zhCN.imGroups.find((i) => i.key === 'zhouWechat')!.name,
    ),
  ).toMatchObject({ company: null, tickets: 0, waiting: 1 });
  for (const key of ['pengshuhuaWechat', 'liuyangWechat']) {
    const group = zhCN.imGroups.find((g) => g.key === key)!;
    expect(groups.find((g) => g.name === group.name)).toMatchObject({
      company: {
        name: zhCN.companies.find((c) => c.key === group.company)!.name,
      },
      tickets: 1,
      waiting: 0,
    });
  }
  const tickets = await query()
    .selectFrom('tickets as t')
    .innerJoin('contacts as c', 'c.id', 't.contactId')
    .select(['t.id', 't.title', 'c.name as contact'])
    .where('t.source', '=', 'wechat')
    .execute();
  const story = (key: string) => zhCN.tickets.find((t) => t.key === key)!;
  const contactName = (key: string) =>
    zhCN.contacts.find((c) => c.key === key)!.name;
  expect(tickets.map((t) => [t.title, t.contact]).sort()).toEqual(
    [
      [story('contractUnique').title, contactName('pengshuhua')],
      [story('campusIsolation').title, contactName('liuyang')],
    ].sort(),
  );
  for (const ticket of tickets) {
    const thread = (await send(admin, 'GET', `/tickets/${ticket.id}/imThread`))
      .body.data;
    expect(thread).toMatchObject({
      bot: zhCN.wechat.botName,
      replyWindowHours: 48,
    });
    expect(thread.deliveries.length).toBeGreaterThan(0);
    expect(thread.deliveries.every((d: Body) => d.state === 'sent')).toBe(true);
  }
  // A person channel: each chat is one customer with the account, written to without a mention.
  const chats = await query()
    .selectFrom('messagingInbound')
    .select(['chatId', 'mentionsBot'])
    .where('platform', '=', 'wechat')
    .execute();
  expect(new Set(chats.map((c) => String(c.chatId).split(':')[0]))).toEqual(
    new Set([DEMO_WECHAT_KF_ID]),
  );
  expect(chats.some((c) => c.mentionsBot)).toBe(false);
  // Shown to outsiders, the demo has no send that failed or waits: every reply is recorded as sent.
  expect(
    await query()
      .selectFrom('messagingOutbound')
      .select('state')
      .where('platform', '=', 'wechat')
      .where('state', '!=', 'sent')
      .execute(),
  ).toEqual([]);
  expect(
    await query()
      .selectFrom('messagingInbound')
      .select(['state', 'reason'])
      .where('platform', '=', 'wechat')
      .where('state', 'not in', ['handled', 'ignored'])
      .execute(),
  ).toEqual(
    // Only the unbound customers' messages wait, kept until their conversation is bound.
    Array.from({ length: 1 }, () => ({
      state: 'waiting',
      reason: 'GROUP_NOT_BOUND',
    })),
  );

  await cleared();
  expect((await send(admin, 'GET', '/supportWechat')).body.data).toMatchObject({
    configured: false,
    connection: { state: 'off' },
  });
  // The demo's connection is gone; support keeps its own row for the next one, without an account.
  expect(
    await query()
      .selectFrom('connections')
      .select('id')
      .where('platform', '=', 'wechat')
      .execute(),
  ).toEqual([]);
  expect(
    await query()
      .selectFrom('supportWechatConnections')
      .select('serviceUserId')
      .execute(),
  ).toEqual([{ serviceUserId: null }]);
  for (const table of [
    'messagingChats',
    'supportImChatContacts',
    'messagingThreads',
    'messagingInbound',
    'messagingOutbound',
    'supportImPeople',
    'supportTranslations',
    'tickets',
    'ticketEntries',
  ] as const)
    expect({
      table,
      rows: await query().selectFrom(table).select('id').execute(),
    }).toEqual({ table, rows: [] });
  expect(reached).toEqual([]);
  expect(
    await query().selectFrom('connectionWebhookEvents').select('id').execute(),
  ).toEqual([]);
});

test("preserves a WeCom connection of one's own on removal and the next import", async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const demo = app.container.resolve(supportDemoToken);
  const query = () =>
    app.container.resolve(databaseManagerToken).connection().query;
  const imported = async () => {
    expect(
      (await send(admin, 'POST', '/demoData/import', { language: 'zh-CN' }))
        .status,
    ).toBe(202);
    await demo.idle();
    expect((await send(admin, 'GET', '/demoData')).body.data).toMatchObject({
      status: 'present',
      error: null,
    });
  };
  const cleared = async () => {
    expect((await send(admin, 'POST', '/demoData/clear', {})).status).toBe(202);
    await demo.idle();
    expect((await send(admin, 'GET', '/demoData')).body.data).toMatchObject({
      status: 'none',
      error: null,
    });
  };
  const support = app.container.resolve(supportWechatToken);
  await imported();
  // A user has saved their own enterprise over the imported demo's connection: its corp ID is theirs. (Its secret is
  // left as it was, so nothing here reaches WeCom.)
  const record = await query()
    .selectFrom('connections')
    .select('settings')
    .where('id', '=', support.connectionId)
    .executeTakeFirstOrThrow();
  await query()
    .updateTable('connections')
    .set({
      name: 'Our support',
      settings: JSON.stringify({
        ...(typeof record.settings === 'string'
          ? JSON.parse(record.settings)
          : record.settings),
        ...{ corpId: 'ww0123456789abcdef' },
      }),
    })
    .where('id', '=', support.connectionId)
    .execute();
  const saved = () =>
    query()
      .selectFrom('connections')
      .selectAll()
      .where('platform', '=', 'wechat')
      .execute();
  const real = await saved();
  expect(real).toHaveLength(1);
  await cleared();
  expect(await saved()).toEqual(real);
  // Now it is a connection that existed before the import: the tickets come in under it, no second one is made.
  await imported();
  expect(await saved()).toEqual(real);
  // A demo reply whose send failed is retried under that connection, still sent without reaching the platform.
  const delivery = await query()
    .selectFrom('messagingOutbound')
    .select(['id', 'subjectId as ticketId'])
    .where('platform', '=', 'wechat')
    .where('kind', '=', 'reply')
    .where('state', '=', 'sent')
    .executeTakeFirstOrThrow();
  await query()
    .updateTable('messagingOutbound')
    .set({ state: 'failed', sentMessageId: null })
    .where('id', '=', String(delivery.id))
    .execute();
  expect(
    (
      await send(
        admin,
        'POST',
        `/tickets/${delivery.ticketId}/imThread/deliveries/${delivery.id}/retry`,
      )
    ).status,
  ).toBe(204);
  await support.channel().drain();
  expect(
    await query()
      .selectFrom('messagingOutbound')
      .select('state')
      .where('id', '=', String(delivery.id))
      .executeTakeFirstOrThrow(),
  ).toEqual({ state: 'sent' });
  await cleared();
  expect(await saved()).toEqual(real);
  expect(reached).toEqual([]);
});
