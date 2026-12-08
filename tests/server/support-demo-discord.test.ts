import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect, vi } from 'vitest';

import { secretPurpose } from '@nocobase/app-plugin-connections/server';
import { discordToken } from '@nocobase/app-plugin-discord/server';
import { secretsServiceToken } from '@nocobase/app-server/secrets';

import { supportDemoToken } from '../../server/providers/demo.js';
import { supportDiscordToken } from '../../server/providers/support-discord.js';
import {
  DEMO_DISCORD_TOKEN,
  DEMO_DISCORD_BOT_ID,
  DEMO_DISCORD_SERVER_ID,
  DEMO_DISCORD_STAFF_ROLE_ID,
  DemoDiscordGateway,
} from '../../server/providers/support-discord/demo-gateway.js';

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
    // Master keys, so the demo's GitHub connection can be sealed as a real one is.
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
  return {
    ...actual,
    demoContent: {
      'zh-CN': {
        ...content,
        companies: content.companies.filter((c) =>
          ['kangrui', 'huaxin', 'yuelai'].includes(c.key),
        ),
        contacts: content.contacts.filter((c) =>
          ['kangrui', 'huaxin', 'yuelai'].includes(c.company),
        ),
        terms: content.terms.filter((t) =>
          ['kangrui', 'huaxin', 'yuelai'].includes(t.company),
        ),
        tickets: content.tickets.filter((t) => t.source === 'discord'),
        imGroups: content.imGroups.filter((g) => g.provider === 'discord'),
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

test('imports Discord connection, channel counts, thread conversations and files, retries locally and removes everything', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const demo = app.container.resolve(supportDemoToken);
  const discord = app.container.resolve(supportDiscordToken);
  const query = app.container.resolve(databaseManagerToken).connection().query;
  expect(
    (await send(admin, 'POST', '/demoData/import', { language: 'zh-CN' }))
      .status,
  ).toBe(202);
  await demo.idle();
  expect((await send(admin, 'GET', '/demoData')).body.data).toMatchObject({
    status: 'present',
    error: null,
  });
  expect((await send(admin, 'GET', '/supportDiscord')).body.data).toMatchObject(
    {
      configured: true,
      enabled: true,
      botName: zhCN.discord.botName,
      staffRoleIds: [DEMO_DISCORD_STAFF_ROLE_ID],
      connection: { state: 'connected' },
    },
  );
  expect(
    (
      await send(admin, 'PUT', '/supportDiscord', {
        enabled: true,
        staffRoleIds: [DEMO_DISCORD_STAFF_ROLE_ID],
      })
    ).status,
  ).toBe(200);
  expect((await send(admin, 'GET', '/supportDiscord')).body.data).toMatchObject(
    {
      botName: zhCN.discord.botName,
      connection: { state: 'connected' },
    },
  );
  // The demo's token never reaches Discord: support's gateway hook answers it with the demo's gateway.
  const gateway = app.container.resolve(discordToken).gatewayFor({
    connectionId: null,
    botToken: DEMO_DISCORD_TOKEN,
    name: zhCN.discord.botName,
  });
  expect(gateway).toBeInstanceOf(DemoDiscordGateway);
  expect(await gateway.bot()).toMatchObject({
    userId: DEMO_DISCORD_BOT_ID,
    name: zhCN.discord.botName,
    readsMessages: true,
  });
  expect(await gateway.servers()).toEqual([
    { id: DEMO_DISCORD_SERVER_ID, name: 'Perchwood Community', icon: null },
  ]);
  await gateway.channel('unused');
  await gateway.guildName('unused');
  await gateway.userName('unused');
  await gateway.startThread({
    channelId: 'unused',
    messageId: 'unused',
    name: 'Demo',
  });
  expect(
    await gateway.post({
      channelId: 'unused',
      text: 'Demo',
      uuid: randomUUID(),
    }),
  ).toMatch(/^\d{17,20}$/u);
  await expect(
    gateway.download('https://cdn.discordapp.com/demo', 100),
  ).rejects.toMatchObject({ code: 'DEMO_NOT_AVAILABLE' });

  const groups = (await send(admin, 'GET', '/supportDiscord/groups')).body
    .data as Body[];
  expect(groups).toHaveLength(4);
  for (const [key, tickets] of [
    ['kangruiDiscord', 1],
    ['huaxinDiscord', 1],
    ['yuelaiDiscord', 3],
  ] as const) {
    const story = zhCN.imGroups.find((g) => g.key === key)!;
    expect(groups.find((g) => g.name === story.name)).toMatchObject({
      external: true,
      tickets,
      waiting: 0,
      company: {
        name: zhCN.companies.find((c) => c.key === story.company)!.name,
      },
    });
  }
  const pending = groups.find(
    (g) => g.name === 'Harbourline Logistics #support',
  )!;
  expect(pending).toMatchObject({ company: null, tickets: 0, waiting: 1 });
  expect(
    (await send(admin, 'GET', '/supportImGroups/channels')).body.data.find(
      (c: Body) => c.provider === 'discord',
    ),
  ).toMatchObject({ connected: true, groups: 4, pending: 1 });
  const waiting = await query
    .selectFrom('messagingInbound')
    .selectAll()
    .where('platform', '=', 'discord')
    .where('state', '=', 'waiting')
    .executeTakeFirstOrThrow();
  expect(waiting).toMatchObject({
    reason: 'GROUP_NOT_BOUND',
    mentionsBot: true,
  });
  expect(JSON.parse(String(waiting.content)).text).toContain(
    `<@${DEMO_DISCORD_BOT_ID}>`,
  );
  const tickets = await query
    .selectFrom('tickets')
    .select(['id', 'title', 'status', 'createdAt', 'customerLanguage'])
    .where('source', '=', 'discord')
    .execute();
  expect(tickets).toHaveLength(5);
  expect(new Set(tickets.map((t) => t.status))).toEqual(
    new Set(['open', 'done', 'paused']),
  );
  const ticketFor = (key: string) =>
    tickets.find(
      (t) => t.title === zhCN.tickets.find((s) => s.key === key)!.title,
    )!;
  // Moving existing stories between channels preserves their relative opening dates.
  const dates = tickets.map((t) => ({
    at: new Date(String(t.createdAt)).getTime(),
    hours: zhCN.tickets.find((s) => s.title === t.title)!.createdHoursAgo,
  }));
  expect(new Set(dates.map((t) => t.at + t.hours * 3_600_000)).size).toBe(1);
  const migration = ticketFor('dataMigration');
  const thread = (await send(admin, 'GET', `/tickets/${migration.id}/imThread`))
    .body.data;
  expect(thread).toMatchObject({
    bot: zhCN.discord.botName,
    colleagues: [
      {
        name: expect.any(String),
      },
    ],
  });
  expect(thread.deliveries.find((d: Body) => d.kind === 'ack')).toMatchObject({
    state: 'sent',
  });
  const incoming = await query
    .selectFrom('messagingInbound')
    .selectAll()
    .where('subjectId', '=', String(migration.id))
    .execute();
  const opening = incoming.find((m) => m.mentionsBot)!;
  expect(String(opening.messageId)).toBe(
    `${opening.chatId}:${opening.rootMessageId}`,
  );
  expect(String(opening.rootMessageId)).toMatch(/^\d{17,20}$/u);
  const staff = incoming.find((m) => m.fromOwnTenant)!;
  expect(
    await query
      .selectFrom('ticketEntries')
      .select('type')
      .where('id', '=', String(staff.resultId))
      .executeTakeFirstOrThrow(),
  ).toEqual({ type: 'reply' });
  expect(String(staff.messageId)).toMatch(
    new RegExp(`^${opening.rootMessageId}:\\d+$`, 'u'),
  );
  const attachmentMessage = incoming.find(
    (m) => JSON.parse(String(m.content)).files.length === 2,
  )!;
  const attachmentEntry = await query
    .selectFrom('ticketEntries')
    .select('content')
    .where('id', '=', String(attachmentMessage.resultId))
    .executeTakeFirstOrThrow();
  expect(String(attachmentEntry.content)).toContain(
    `${zhCN.contacts.find((c) => c.key === 'fangjunjie')!.name}：`,
  );
  const files = await query
    .selectFrom('supportFiles')
    .select(['id', 'mimeType'])
    .where('ownerId', '=', String(attachmentMessage.resultId))
    .execute();
  expect(files.map((f) => f.mimeType).sort()).toEqual([
    'text/csv',
    'text/plain',
  ]);
  // As Discord brings them: listed under the words, never written into them.
  expect(String(attachmentEntry.content)).not.toContain('attachment://');
  const notes = await query
    .selectFrom('ticketEntries')
    .select('id')
    .where('ticketId', '=', String(migration.id))
    .where('type', '=', 'note')
    .execute();
  expect(notes.length).toBeGreaterThan(0);
  expect(
    await query
      .selectFrom('messagingOutbound')
      .select('id')
      .where(
        'resultId',
        'in',
        notes.map((n) => String(n.id)),
      )
      .execute(),
  ).toEqual([]);
  const english = ticketFor('englishSlowBookings');
  expect(english.customerLanguage).toBe('en-US');
  expect(
    await query
      .selectFrom('supportTranslations')
      .select(['sourceKey', 'language', 'targetLanguage', 'runId'])
      .where('ticketId', '=', String(english.id))
      .execute(),
  ).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        sourceKey: 'ticket',
        language: 'en-US',
        targetLanguage: 'zh-CN',
        runId: null,
      }),
    ]),
  );
  const englishAck = await query
    .selectFrom('messagingOutbound')
    .select('content')
    .where('subjectId', '=', String(english.id))
    .where('kind', '=', 'ack')
    .executeTakeFirstOrThrow();
  expect(String(englishAck.content)).toMatch(/Ticket #\d+ is open/u);
  // Its intake ran no agent: the only runs are those its story recorded from real runs, finished as they were.
  const recorded = zhCN.tickets
    .filter((t) => t.source === 'discord')
    .reduce(
      (sum, t) =>
        sum +
        (t.triages?.length ?? 0) +
        (t.noSimilar ? 1 : 0) +
        (t.investigation ? 1 : 0) +
        (t.brief ? 1 : 0),
      0,
    );
  const runs = await query
    .selectFrom('supportAgentRuns')
    .select(['status', 'trigger'])
    .execute();
  expect(runs).toHaveLength(recorded);
  expect(runs.filter((run) => run.status !== 'succeeded')).toEqual([]);
  // Shown to outsiders, the demo has no send that failed.
  expect(thread.deliveries.filter((d: Body) => d.state === 'failed')).toEqual(
    [],
  );
  // Binding the waiting demo mention replays Discord's stored message through the real intake path, locally.
  expect(
    (
      await send(admin, 'PUT', `/supportDiscord/groups/${pending.id}/binding`, {
        companyId: groups.find((g) => g.name === 'Kangrui Medical #support')!
          .company.id,
      })
    ).status,
  ).toBe(200);
  await discord.channel().drain();
  expect(
    (await send(admin, 'GET', '/supportDiscord/groups')).body.data.find(
      (g: Body) => g.id === pending.id,
    ),
  ).toMatchObject({ waiting: 0, tickets: 1 });
  expect((await send(admin, 'POST', '/demoData/clear', {})).status).toBe(202);
  await demo.idle();
  expect((await send(admin, 'GET', '/demoData')).body.data).toMatchObject({
    status: 'none',
    error: null,
  });
  expect((await send(admin, 'GET', '/supportDiscord')).body.data).toMatchObject(
    { configured: false, connection: { state: 'off' } },
  );
  for (const table of [
    'connections',
    'messagingChats',
    'supportImChatContacts',
    'messagingThreads',
    'messagingInbound',
    'messagingOutbound',
    'supportImPeople',
    'supportTranslations',
    'supportAgentRuns',
    'tickets',
    'ticketEntries',
    'supportFiles',
  ] as const)
    expect({
      table,
      rows: await query.selectFrom(table).select('id').execute(),
    }).toEqual({ table, rows: [] });
});

test('preserves a replacement and preexisting real Discord connection', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const demo = app.container.resolve(supportDemoToken);
  const discord = app.container.resolve(supportDiscordToken);
  const query = app.container.resolve(databaseManagerToken).connection().query;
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
  // A bot of one's own saved over the demo's, without opening its connection here.
  const channel = discord.channel();
  channel.disconnect();
  const id = discord.connectionId;
  await query
    .updateTable('connections')
    .set({
      name: 'Our real bot',
      identity: JSON.stringify({
        userId: '200000000000000001',
        applicationId: '200000000000000001',
        name: 'Our real bot',
        readsMessages: true,
      }),
      settings: JSON.stringify({ staffRoleIds: ['200000000000000002'] }),
      secrets: app.container
        .resolve(secretsServiceToken)
        .seal(JSON.stringify({ botToken: 'test-real-bot' }), {
          purpose: secretPurpose('discord'),
          aad: [id],
        }),
    })
    .where('id', '=', id)
    .execute();
  // Discord's: the demo's other connections (Feishu, Slack) come and go with it.
  const discordConnections = () =>
    query
      .selectFrom('connections')
      .selectAll()
      .where('platform', '=', 'discord')
      .execute();
  const real = await discordConnections();
  const connect = vi.spyOn(channel, 'connect');
  await cleared();
  expect(await discordConnections()).toEqual(real);
  await imported();
  expect(await discordConnections()).toEqual(real);
  // A demo reply whose send failed is retried under that connection, still sent without reaching Discord.
  const failed = await query
    .selectFrom('messagingOutbound')
    .select(['id', 'subjectId as ticketId'])
    .where('platform', '=', 'discord')
    .where('kind', '=', 'reply')
    .where('state', '=', 'sent')
    .executeTakeFirstOrThrow();
  await query
    .updateTable('messagingOutbound')
    .set({ state: 'failed', sentMessageId: null })
    .where('id', '=', String(failed.id))
    .execute();
  expect(
    (
      await send(
        admin,
        'POST',
        `/tickets/${failed.ticketId}/imThread/deliveries/${failed.id}/retry`,
      )
    ).status,
  ).toBe(204);
  await discord.channel().drain();
  expect(
    await query
      .selectFrom('messagingOutbound')
      .select('state')
      .where('id', '=', String(failed.id))
      .executeTakeFirstOrThrow(),
  ).toEqual({ state: 'sent' });
  await cleared();
  expect(await discordConnections()).toEqual(real);
  expect(connect).not.toHaveBeenCalled();
  connect.mockRestore();
});
