import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect, vi } from 'vitest';

import { supportDemoToken } from '../../server/providers/demo.js';
import { slackToken } from '@nocobase/app-plugin-slack/server';
import { connectionsToken } from '@nocobase/app-plugin-connections/server';

import { supportSlackToken } from '../../server/providers/support-slack.js';
import {
  DEMO_SLACK_BOT_TOKEN,
  DEMO_SLACK_CHANNEL_ID,
  DemoSlackGateway,
} from '../../server/providers/support-slack/demo-gateway.js';
import { supportChannelNotificationsToken } from '../../server/providers/support-channel-notifications.js';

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
  // Imported here: a mock factory runs before the file's own imports.
  const { multilingualTickets } =
    await import('../../server/support/demo/content/multilingual.js');
  return {
    ...actual,
    demoContent: {
      'zh-CN': {
        ...content,
        companies: content.companies.filter((c) =>
          ['haichuan', 'xinghe'].includes(c.key),
        ),
        contacts: content.contacts.filter((c) =>
          ['haichuan', 'xinghe'].includes(c.company),
        ),
        terms: content.terms.filter((t) =>
          ['haichuan', 'xinghe'].includes(t.company),
        ),
        tickets: content.tickets.filter(
          (t) =>
            t.source === 'slack' &&
            // The multilingual conversations have their own suite (`support-demo-translations.test.ts`).
            !multilingualTickets.some((m) => m.key === t.key),
        ),
        imGroups: content.imGroups.filter((g) => g.provider === 'slack'),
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

test('imports Slack demo connection, channels, timeline, attachments and translation, then removes them', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const demo = app.container.resolve(supportDemoToken);
  const query = () =>
    app.container.resolve(databaseManagerToken).connection().query;
  await demo.generate({ actorId: admin.user.id, language: 'zh-CN' });
  await demo.idle();
  expect(await demo.status(true)).toMatchObject({
    status: 'present',
    error: null,
  });
  expect((await send(admin, 'GET', '/supportSlack')).body.data).toMatchObject({
    configured: true,
    enabled: true,
    botName: zhCN.slack.botName,
    teamName: zhCN.slack.teamName,
    connection: { state: 'connected' },
  });
  const emptyTokenSave = await send(admin, 'PUT', '/supportSlack', {
    enabled: true,
  });
  expect(emptyTokenSave.status).toBe(200);
  expect(emptyTokenSave.body.data).toMatchObject({
    configured: true,
    enabled: true,
    botName: zhCN.slack.botName,
    teamName: zhCN.slack.teamName,
    connection: { state: 'connected' },
  });
  // Every demo gateway method is local; even its download refusal never asks Slack.
  const gateway = app.container.resolve(slackToken).gatewayFor({
    connectionId: null,
    botToken: DEMO_SLACK_BOT_TOKEN,
    appToken: 'unused',
    name: zhCN.slack.botName,
    teamName: zhCN.slack.teamName,
  });
  expect(gateway).toBeInstanceOf(DemoSlackGateway);
  expect(await gateway.bot()).toMatchObject({
    name: zhCN.slack.botName,
    teamName: zhCN.slack.teamName,
  });
  await gateway.checkAppToken();
  expect(
    await gateway.post({
      channel: 'CDEMO',
      threadTs: '1.000001',
      text: 'Demo reply',
    }),
  ).toMatch(/^\d+\.\d{6}$/u);
  await gateway.upload({ channel: 'CDEMO', threadTs: '1.000001', files: [] });
  await expect(
    gateway.download({ id: 'FDEMO', url: null, mimeType: null }),
  ).rejects.toMatchObject({ code: 'DEMO_NOT_AVAILABLE' });
  const slackGroups = (await send(admin, 'GET', '/supportSlack/groups')).body
    .data as Body[];
  expect(slackGroups).toHaveLength(3);
  expect(slackGroups.find((g) => g.name === 'ext-haichuan')).toMatchObject({
    external: true,
    company: {
      name: zhCN.companies.find((c) => c.key === 'haichuan')!.name,
    },
    tickets: 2,
    waiting: 0,
  });
  expect(slackGroups.find((g) => g.name === 'xinghe-support')).toMatchObject({
    external: false,
    tickets: 2,
    waiting: 0,
  });
  expect(slackGroups.find((g) => g.name === 'ext-mingshi')).toMatchObject({
    company: null,
    tickets: 0,
    waiting: 1,
  });
  expect(
    (await send(admin, 'GET', '/supportImGroups/channels')).body.data.find(
      (c: Body) => c.provider === 'slack',
    ),
  ).toMatchObject({ connected: true, groups: 3, pending: 1 });
  const slackTickets = await query()
    .selectFrom('tickets')
    .select(['id', 'title', 'status', 'customerLanguage'])
    .where('source', '=', 'slack')
    .execute();
  expect(slackTickets).toHaveLength(4);
  expect(new Set(slackTickets.map((t) => t.status)).size).toBe(3);
  const invoice = slackTickets.find(
    (t) =>
      t.title === zhCN.tickets.find((t) => t.key === 'invoiceTitle')!.title,
  )!;
  expect(invoice.customerLanguage).toBe('en-US');
  expect(
    await query()
      .selectFrom('supportTranslations')
      .select(['sourceKey', 'language', 'targetLanguage', 'text'])
      .where('ticketId', '=', String(invoice.id))
      .execute(),
  ).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        sourceKey: 'ticket',
        language: 'en-US',
        targetLanguage: 'zh-CN',
        text: zhCN.tickets.find((t) => t.key === 'invoiceTitle')!.translation!
          .text,
      }),
    ]),
  );
  // The team's replies went out in English, translated from what the colleague wrote in Chinese, which they keep.
  expect(
    await query()
      .selectFrom('ticketEntries')
      .select(['content', 'originalContent', 'originalLanguage'])
      .where('ticketId', '=', String(invoice.id))
      .where('type', '=', 'reply')
      .orderBy('at')
      .execute(),
  ).toEqual(
    zhCN.tickets
      .find((t) => t.key === 'invoiceTitle')!
      .steps.filter((step) => step.kind === 'reply')
      .map((step) => ({
        content: step.text,
        originalContent: step.original,
        originalLanguage: 'zh-CN',
      })),
  );
  const invoiceThread = (
    await send(admin, 'GET', `/tickets/${invoice.id}/imThread`)
  ).body.data;
  expect(
    invoiceThread.deliveries.find((d: Body) => d.kind === 'ack'),
  ).toMatchObject({ state: 'sent' });
  const ack = await query()
    .selectFrom('messagingOutbound')
    .select('content')
    .where('subjectId', '=', String(invoice.id))
    .where('kind', '=', 'ack')
    .executeTakeFirstOrThrow();
  expect(String(ack.content)).toMatch(/Ticket #\d+ is open/u);
  const price = slackTickets.find(
    (t) => t.title === zhCN.tickets.find((t) => t.key === 'posPrice')!.title,
  )!;
  const priceEntries = await query()
    .selectFrom('ticketEntries')
    .select(['id', 'content', 'type'])
    .where('ticketId', '=', String(price.id))
    .execute();
  const slackFiles = await query()
    .selectFrom('supportFiles')
    .select(['id', 'filename', 'mimeType', 'ownerId'])
    .where('ownerType', '=', 'ticketEntry')
    .where(
      'ownerId',
      'in',
      priceEntries.map((e) => String(e.id)),
    )
    .execute();
  const attachmentEntry = priceEntries.find(
    (e) => String(e.id) === String(slackFiles[0]?.ownerId),
  )!;
  expect(slackFiles.map((f) => f.mimeType).sort()).toEqual([
    'image/png',
    'text/csv',
  ]);
  // As Slack brings them: listed under the words, never written into them.
  expect(String(attachmentEntry.content)).not.toContain('attachment://');
  const incomingFiles = await query()
    .selectFrom('messagingInbound')
    .select('content')
    .where('resultId', '=', String(attachmentEntry.id))
    .executeTakeFirstOrThrow();
  expect(JSON.parse(String(incomingFiles.content))).toMatchObject({
    fileCount: 2,
    files: expect.arrayContaining([
      expect.objectContaining({ name: 'affected-stores.csv' }),
    ]),
  });
  const promo = slackTickets.find(
    (t) => t.title === zhCN.tickets.find((t) => t.key === 'promoSync')!.title,
  )!;
  expect(
    (await send(admin, 'GET', `/tickets/${promo.id}/imThread`)).body.data
      .colleagues,
  ).toEqual([
    expect.objectContaining({
      name: zhCN.staff.find((s) => s.key === 'agentB')!.name,
    }),
  ]);
  const slackMention = await query()
    .selectFrom('messagingInbound')
    .select(['content', 'messageId', 'chatId'])
    .where('subjectId', '=', String(invoice.id))
    .where('mentionsBot', '=', true)
    .executeTakeFirstOrThrow();
  expect(JSON.parse(String(slackMention.content)).text).toMatch(
    /^<@U[A-Z0-9]+> /u,
  );
  expect(String(slackMention.messageId)).toMatch(/^C[A-Z0-9]+:\d+\.\d{6}$/u);
  // Internal notes are kept on the ticket and never become channel deliveries.
  const notes = priceEntries.filter((e) => e.type === 'note');
  expect(notes.length).toBeGreaterThan(0);
  expect(
    await query()
      .selectFrom('messagingOutbound')
      .select('id')
      .where(
        'resultId',
        'in',
        notes.map((e) => String(e.id)),
      )
      .execute(),
  ).toEqual([]);
  // The team's ticket push posts to the demo bot's channel, which has notifications on for it; the sweep's posts go
  // through the demo's gateway, which sends nothing to Slack.
  const pushes = (await send(admin, 'GET', '/channelNotificationRules')).body
    .data;
  expect(
    pushes.map((rule: { event: string; channelId: string }) => [
      rule.event,
      rule.channelId,
    ]),
  ).toEqual(
    expect.arrayContaining(
      zhCN.channelPushes!.map((push) => [push.event, DEMO_SLACK_CHANNEL_ID]),
    ),
  );
  expect(pushes).toHaveLength(zhCN.channelPushes!.length);
  // Notifications are on for it, as for any new Slack connection.
  const [slackConnection] = await app.container
    .resolve(connectionsToken)
    .list('slack');
  expect(slackConnection.capabilities).toContain('notifications');
  // Nothing of the story is recent enough to post now; an hour after a ticket's SLA ran out, it is.
  const late = await query()
    .selectFrom('tickets')
    .select('slaDueAt')
    .where('slaDueAt', 'is not', null)
    .where('status', '!=', 'done')
    .orderBy('slaDueAt', 'desc')
    .executeTakeFirstOrThrow();
  await app.container
    .resolve(supportChannelNotificationsToken)
    .sweep(new Date(new Date(String(late.slaDueAt)).getTime() + 3_600_000));
  const pushed = await query()
    .selectFrom('channelNotificationSends')
    .select('notificationId')
    .execute();
  expect(pushed.length).toBeGreaterThan(0);
  expect(pushed.every((row) => row.notificationId)).toBe(true);
  // Shown to outsiders, the demo has no send that failed.
  expect(
    await query()
      .selectFrom('messagingOutbound')
      .select('id')
      .where('platform', '=', 'slack')
      .where('state', '=', 'failed')
      .execute(),
  ).toEqual([]);

  await demo.clear({ actorId: admin.user.id });
  await demo.idle();
  expect(await demo.status(true)).toMatchObject({
    status: 'none',
    error: null,
  });
  expect((await send(admin, 'GET', '/supportSlack')).body.data).toMatchObject({
    configured: false,
    connection: { state: 'off' },
  });
  // The demo's connection is gone; support keeps its own row for the next one, without an account.
  expect(
    await query()
      .selectFrom('connections')
      .select('id')
      .where('platform', '=', 'slack')
      .execute(),
  ).toEqual([]);
  expect(
    await query()
      .selectFrom('supportSlackConnections')
      .select('serviceUserId')
      .execute(),
  ).toEqual([{ serviceUserId: expect.any(String) }]);
  // Its push went with it, and what the push posted from the notification log.
  expect(
    await query()
      .selectFrom('notificationDispatches')
      .select('id')
      .where(
        'id',
        'in',
        pushed.map((row) => String(row.notificationId)),
      )
      .execute(),
  ).toEqual([]);
  expect(
    await query()
      .selectFrom('notificationDeliveries')
      .select('id')
      .where(
        'notificationId',
        'in',
        pushed.map((row) => String(row.notificationId)),
      )
      .execute(),
  ).toEqual([]);
  expect(
    await query().selectFrom('channelNotificationRules').select('id').execute(),
  ).toEqual([]);
  expect(
    await query().selectFrom('channelNotificationSends').select('id').execute(),
  ).toEqual([]);
  for (const table of [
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
      rows: await query().selectFrom(table).select('id').execute(),
    }).toEqual({ table, rows: [] });
});

test('preserves a replacement Slack connection and an existing connection on the next import and removal', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const demo = app.container.resolve(supportDemoToken);
  const slack = app.container.resolve(supportSlackToken);
  const query = () =>
    app.container.resolve(databaseManagerToken).connection().query;
  const imported = async () => {
    await demo.generate({ actorId: admin.user.id, language: 'zh-CN' });
    await demo.idle();
    expect(await demo.status(true)).toMatchObject({
      status: 'present',
      error: null,
    });
  };
  const cleared = async () => {
    await demo.clear({ actorId: admin.user.id });
    await demo.idle();
    expect(await demo.status(true)).toMatchObject({
      status: 'none',
      error: null,
    });
  };
  await imported();
  // A user has saved their own app over the imported demo's connection: its last test names their own bot. (Saved
  // here without its tokens, which would open a real Socket Mode connection.)
  await query()
    .updateTable('connections')
    .set({
      name: 'Our support bot',
      identity: JSON.stringify({
        userId: 'UREALTEST',
        name: 'Our support bot',
        teamId: 'TREALTEST',
        teamName: 'Our workspace',
      }),
    })
    .where('id', '=', slack.connectionId)
    .execute();
  const saved = () =>
    query()
      .selectFrom('connections')
      .selectAll()
      .where('platform', '=', 'slack')
      .execute();
  const real = await saved();
  expect(real).toHaveLength(1);
  await cleared();
  expect(await saved()).toEqual(real);
  // Now it is a real connection that existed before import.
  await imported();
  expect(await saved()).toEqual(real);
  // A demo reply whose send failed is retried under that connection, still sent without reaching Slack.
  const delivery = await query()
    .selectFrom('messagingOutbound')
    .select(['id', 'subjectId as ticketId'])
    .where('platform', '=', 'slack')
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
  await slack.channel().drain();
  expect(
    await query()
      .selectFrom('messagingOutbound')
      .select('state')
      .where('id', '=', String(delivery.id))
      .executeTakeFirstOrThrow(),
  ).toEqual({ state: 'sent' });
  await cleared();
  expect(await saved()).toEqual(real);
});

test('the installation’s own push rules never post the demo’s tickets, and still post its own', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const demo = app.container.resolve(supportDemoToken);
  const query = () =>
    app.container.resolve(databaseManagerToken).connection().query;
  // Rules of the installation's own, there before the import. Their connection does not exist, so nothing can be sent.
  const own = { sla: randomUUID(), unassigned: randomUUID() };
  const madeAt = new Date();
  for (const [id, event, delayMinutes] of [
    [own.sla, 'ticketSlaBreached', null],
    [own.unassigned, 'ticketUnassigned', 60],
  ] as const)
    await query()
      .insertInto('channelNotificationRules')
      .values({
        id,
        event,
        connectionId: 'the-installations-own',
        channelId: '123456789012345678',
        delayMinutes,
        enabled: true,
        createdAt: madeAt,
        updatedAt: madeAt,
      })
      .execute();
  await demo.generate({ actorId: admin.user.id, language: 'zh-CN' });
  await demo.idle();
  expect(await demo.status(true)).toMatchObject({ status: 'present' });

  // One of the demo's tickets and one of the installation's, alike: open, with an SLA and without an owner.
  const demoTicket = await query()
    .selectFrom('tickets')
    .selectAll()
    .where('status', '=', 'open')
    .where('resolutionDueAt', 'is not', null)
    .orderBy('number', 'asc')
    .executeTakeFirstOrThrow();
  await query()
    .updateTable('tickets')
    .set({ ownerId: null })
    .where('id', '=', demoTicket.id)
    .execute();
  const highest = await query()
    .selectFrom('tickets')
    .select('number')
    .orderBy('number', 'desc')
    .executeTakeFirstOrThrow();
  const ownTicketId = randomUUID();
  await query()
    .insertInto('tickets')
    .values({
      ...demoTicket,
      ownerId: null,
      id: ownTicketId,
      number: Number(highest.number) + 1,
    })
    .execute();

  const hour = 3_600_000;
  const at = (value: unknown) => new Date(String(value)).getTime();
  const pushes = app.container.resolve(supportChannelNotificationsToken);
  // Past the hour both waited for an owner, then past the due time of both.
  await pushes.sweep(new Date(at(demoTicket.createdAt) + 2 * hour));
  await pushes.sweep(new Date(at(demoTicket.resolutionDueAt) + hour));

  const recorded = await query()
    .selectFrom('channelNotificationSends as s')
    .innerJoin('channelNotificationRules as r', 'r.id', 's.ruleId')
    .select(['s.ruleId', 's.factKey', 'r.event', 'r.channelId'])
    .execute();
  const ticketsOf = (rows: typeof recorded) => [
    ...new Set(rows.map((row) => String(row.factKey).split(':')[0])),
  ];
  for (const ruleId of [own.sla, own.unassigned])
    expect(ticketsOf(recorded.filter((row) => row.ruleId === ruleId))).toEqual([
      ownTicketId,
    ]);
  // The demo's own rules post the demo's tickets, to its made-up channel.
  for (const event of ['ticketSlaBreached', 'ticketUnassigned'])
    expect(
      ticketsOf(
        recorded.filter(
          (row) =>
            row.event === event && row.channelId === DEMO_SLACK_CHANNEL_ID,
        ),
      ),
    ).toContain(demoTicket.id);
});
