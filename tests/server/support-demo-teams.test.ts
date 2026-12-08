import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect, vi } from 'vitest';

import { supportDemoToken } from '../../server/providers/demo.js';
import { teamsToken } from '@nocobase/app-plugin-teams/server';

import { supportTeamsToken } from '../../server/providers/support-teams.js';
import {
  DEMO_TEAMS_APP_ID,
  DEMO_TEAMS_SECRET,
  DEMO_TEAMS_TENANT_ID,
  DemoTeamsGateway,
  DemoTeamsGraph,
} from '../../server/providers/support-teams/demo-gateway.js';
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
  const tickets = content.tickets.filter((t) => t.source === 'teams');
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
        imGroups: content.imGroups.filter((g) => g.provider === 'teams'),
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

test('imports the Teams demo connection, its channels and tickets without reaching Microsoft, then removes them', async ({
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
  expect((await send(admin, 'GET', '/supportTeams')).body.data).toMatchObject({
    configured: true,
    enabled: true,
    appId: DEMO_TEAMS_APP_ID,
    tenantId: DEMO_TEAMS_TENANT_ID,
    fileConsent: 'consented',
    lastActivityAt: expect.any(String),
    connection: { state: 'connected' },
  });
  const credentials = {
    connectionId: null,
    appId: DEMO_TEAMS_APP_ID,
    appSecret: DEMO_TEAMS_SECRET,
    tenantId: DEMO_TEAMS_TENANT_ID,
    multiTenant: false,
  };
  expect(
    app.container.resolve(teamsToken).gatewayFor(credentials),
  ).toBeInstanceOf(DemoTeamsGateway);
  expect(
    app.container.resolve(teamsToken).graphFor(credentials),
  ).toBeInstanceOf(DemoTeamsGraph);
  const groups = (await send(admin, 'GET', '/supportTeams/groups')).body
    .data as Body[];
  const bound = zhCN.imGroups.find((g) => g.key === 'lvyuanTeams')!;
  const unbound = zhCN.imGroups.find((g) => g.key === 'prospectTeams')!;
  expect(groups).toHaveLength(2);
  expect(groups.find((g) => g.name === bound.name)).toMatchObject({
    external: true,
    company: {
      name: zhCN.companies.find((c) => c.key === 'lvyuan')!.name,
    },
    tickets: 2,
    waiting: 0,
  });
  expect(groups.find((g) => g.name === unbound.name)).toMatchObject({
    company: null,
    tickets: 0,
    waiting: 1,
  });
  expect(
    (await send(admin, 'GET', '/supportImGroups/channels')).body.data.find(
      (c: Body) => c.provider === 'teams',
    ),
  ).toMatchObject({ connected: true, groups: 2, pending: 1 });
  const tickets = await query()
    .selectFrom('tickets')
    .select(['id', 'title'])
    .where('source', '=', 'teams')
    .execute();
  const story = (key: string) => zhCN.tickets.find((t) => t.key === key)!;
  expect(tickets.map((t) => t.title).sort()).toEqual(
    [story('dingtalkNotice').title, story('stationScope').title].sort(),
  );
  const ticketOf = (key: string) =>
    String(tickets.find((t) => t.title === story(key).title)!.id);
  for (const ticket of tickets) {
    const thread = (await send(admin, 'GET', `/tickets/${ticket.id}/imThread`))
      .body.data;
    expect(thread).toMatchObject({
      group: { name: bound.name },
      bot: zhCN.teams.botName,
      closed: false,
    });
    expect(thread.deliveries.length).toBeGreaterThan(0);
    expect(thread.deliveries.every((d: Body) => d.state === 'sent')).toBe(true);
  }
  // A colleague answered in the channel itself rather than on the ticket.
  expect(
    (
      await send(
        admin,
        'GET',
        `/tickets/${ticketOf('dingtalkNotice')}/imThread`,
      )
    ).body.data.colleagues,
  ).toHaveLength(1);
  // The opening message mentioned the bot, as Teams sends it, the mention taken out of its words; the follow-up came
  // from the customer's colleague in the same thread.
  const inbound = await query()
    .selectFrom('messagingInbound')
    .select(['content', 'messageId', 'senderName', 'mentionsBot'])
    .where('subjectId', '=', ticketOf('stationScope'))
    .execute();
  const opening = inbound.find((m) => m.mentionsBot)!;
  expect(String(opening.messageId)).toMatch(
    /^19:[0-9a-z]+@thread\.tacv2;messageid=\d+\|\d+$/u,
  );
  expect(JSON.parse(String(opening.content)).text).not.toMatch(/<at>/u);
  const contactName = (key: string) =>
    zhCN.contacts.find((c) => c.key === key)!.name;
  expect(inbound.map((m) => m.senderName)).toEqual(
    expect.arrayContaining([contactName('tanxiaoyu')]),
  );
  // Shown to outsiders, the demo has no send that failed or waits: every reply is recorded as sent.
  expect(
    await query()
      .selectFrom('messagingOutbound')
      .select('state')
      .where('platform', '=', 'teams')
      .where('state', '!=', 'sent')
      .execute(),
  ).toEqual([]);
  // What a channel no company is bound to yet waits there, as it would; everything else was taken in.
  expect(
    await query()
      .selectFrom('messagingInbound')
      .select('state')
      .where('platform', '=', 'teams')
      .where('state', 'not in', ['handled', 'ignored'])
      .execute(),
  ).toEqual([{ state: 'waiting' }]);

  await cleared();
  expect((await send(admin, 'GET', '/supportTeams')).body.data).toMatchObject({
    configured: false,
    connection: { state: 'off' },
  });
  // The demo's connection is gone; support keeps its own row for the next one, without an account.
  expect(
    await query()
      .selectFrom('connections')
      .select('id')
      .where('platform', '=', 'teams')
      .execute(),
  ).toEqual([]);
  expect(
    await query()
      .selectFrom('supportTeamsConnections')
      .select(['serviceUserId', 'lastActivityAt'])
      .execute(),
  ).toEqual([{ serviceUserId: null, lastActivityAt: null }]);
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
});

test("preserves a Teams connection of one's own on removal and the next import", async ({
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
  const support = app.container.resolve(supportTeamsToken);
  await imported();
  // A user has saved their own app over the imported demo's connection: its app id is theirs. (Its secret is left as
  // it was, so nothing here reaches Microsoft.)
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
        ...{ appId: '0b7d2c4e-1a2b-4c3d-8e9f-a0b1c2d3e4f5' },
      }),
    })
    .where('id', '=', support.connectionId)
    .execute();
  const saved = () =>
    query()
      .selectFrom('connections')
      .selectAll()
      .where('platform', '=', 'teams')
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
    .where('platform', '=', 'teams')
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
