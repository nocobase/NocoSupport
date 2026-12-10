import { randomUUID, createHash } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import {
  connectionsToken,
  type ConnectionRecord,
} from '@nocobase/app-plugin-connections/server';
import {
  DiscordError,
  discordToken,
} from '@nocobase/app-plugin-discord/server';
import {
  FeishuApiError,
  feishuToken,
} from '@nocobase/app-plugin-feishu/server';
import { SlackApiError, slackToken } from '@nocobase/app-plugin-slack/server';
import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { lifecycleRuntimeToken } from '../../server/providers/lifecycles.js';
import { supportChannelNotificationsToken } from '../../server/providers/support-channel-notifications.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import type { ChannelNotificationSweepResult } from '../../server/support/channel-notification-sweep.js';
import {
  channelNotificationKey,
  cut,
  removeRules,
  ticketCreatedKey,
  ticketCreatedMessage,
  whoLine,
} from '../../server/support/channel-notifications.js';
import { readSetting, saveSetting } from '../../server/support/settings.js';
import { createTicket } from '../../server/support/tickets.js';

/**
 * The notification's id the stubbed sender answers, one per key and as short as a real one: the column holds 64
 * characters, which SQLite does not enforce and PostgreSQL does.
 */
const notificationIdOf = (key: string): string =>
  `n-${createHash('sha256').update(key).digest('hex').slice(0, 32)}`;

// The channel notification rules (server/support/channel-notifications.ts): their routes, and a new ticket posted once
// per enabled rule after it commits. Connections, Discord and the notification service are fakes: nothing reaches a
// real platform.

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
type TestApp = Parameters<typeof signIn>[0];
type Body = Record<string, any>;
type App = { container: { resolve<T>(token: unknown): T } };

const BOT_CHANNEL = '100000000000000001';
const OTHER_CHANNEL = '100000000000000002';
const FEISHU_GROUP = 'oc_0123456789abcdef0123456789abcdef';
const SLACK_CHANNEL = 'C0123456789';
/** The channel the second Discord bot posts in. */
const HOOK_CHANNEL = '100000000000000003';

const operationKey = () => `${Date.now()}.${randomUUID()}`;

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
      'Idempotency-Key': operationKey(),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : undefined) as Body,
  };
}

async function person(
  testApp: TestApp,
  admin: Session,
  username: string,
  sets: string[],
) {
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

const resolve = <T>(app: unknown, token: unknown): T =>
  (app as App).container.resolve<T>(token);
const db = (app: unknown) =>
  resolve<{ connection(): any }>(app, databaseManagerToken).connection();

function connection(
  id: string,
  platform: string,
  extra: Partial<ConnectionRecord> = {},
): ConnectionRecord {
  const at = new Date('2026-12-01T08:00:00.000Z');
  return {
    id,
    platform,
    name: platform,
    enabled: true,
    settings: {},
    identity: { name: `${id} bot` },
    capabilities:
      platform === 'discord' || platform === 'feishu' || platform === 'slack'
        ? ['notifications']
        : [],
    capabilityChecks: null,
    state: 'ok',
    lastError: null,
    checkedAt: at,
    failures: 0,
    pausedUntil: null,
    createdAt: at,
    updatedAt: at,
    ...extra,
  };
}

const CONNECTIONS = [
  connection('bot', 'discord'),
  connection('quiet-bot', 'discord', { capabilities: [] }),
  // A second Discord bot, posting alerts.
  connection('hook', 'discord', { identity: { name: 'Alerts' } }),
  connection('feishu', 'feishu'),
  connection('slack', 'slack'),
  connection('teams', 'teams'),
];

/** Connections, Discord and the notification service as fakes; `sent` records each notification sent. */
function fakes(app: unknown) {
  const connections = resolve<Body>(app, connectionsToken);
  vi.spyOn(connections, 'get').mockImplementation(async (id: unknown) =>
    CONNECTIONS.find((one) => one.id === id),
  );
  vi.spyOn(connections, 'list').mockImplementation(async (platform?: unknown) =>
    CONNECTIONS.filter((one) => !platform || one.platform === platform),
  );
  const discord = resolve<Body>(app, discordToken);
  vi.spyOn(discord, 'postableChannels').mockImplementation(
    async (id: unknown) => {
      if (id === 'quiet-bot')
        throw new DiscordError(
          'NOTIFICATIONS_OFF',
          'The connection has notifications switched off.',
        );
      return [
        {
          serverId: 's-1',
          serverName: 'NocoBase',
          channels: [{ id: BOT_CHANNEL, name: 'support' }],
        },
      ];
    },
  );
  const feishu = resolve<Body>(app, feishuToken);
  vi.spyOn(feishu, 'postableGroups').mockImplementation(async (id: unknown) => {
    if (id !== 'feishu')
      throw new FeishuApiError('CONNECTION_NOT_FOUND', 'No such connection.');
    return [{ id: FEISHU_GROUP, name: '支持团队', avatar: null }];
  });
  const slack = resolve<Body>(app, slackToken);
  vi.spyOn(slack, 'postableChannels').mockImplementation(
    async (id: unknown) => {
      if (id !== 'slack')
        throw new SlackApiError('CONNECTION_NOT_FOUND', 'No such connection.');
      return [{ id: SLACK_CHANNEL, name: 'support', private: false }];
    },
  );
  const notifications = resolve<Body>(app, notificationServiceToken);
  const sent = vi
    .spyOn(notifications, 'send')
    .mockImplementation(async (input: any) => ({
      notificationId: notificationIdOf(input.idempotencyKey),
      idempotencyKey: input.idempotencyKey,
      deduplicated: false,
      status: 'completed',
      deliveries: [
        {
          id: 'd-1',
          channelName: 'discord',
          channelType: 'discord',
          provider: { type: 'discord' },
          attemptCount: 1,
          status: 'accepted',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    }));
  return { sent };
}

let worlds = 0;

async function world(testApp: TestApp, app: unknown) {
  const n = ++worlds;
  await db(app)
    .query.deleteFrom('channelNotificationRules')
    .allowAllRows()
    .execute();
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, `cnagent${n}`, ['support-agent']);
  const lead = await person(testApp, admin, `cnlead${n}`, [
    'support-supervisor',
  ]);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `频道客户${n}`,
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: '韩梅梅',
      email: `channel-customer${n}@example.test`,
      companyId: company.id,
    })
  ).body.data;
  return { admin, agent, lead, company, contact };
}

const newTicket = (session: Session, w: Body, extra: Body = {}) =>
  send(session, 'POST', '/tickets', {
    title: '登录页打不开',
    description: '从今天早上开始，所有人都打不开登录页。',
    companyId: w.company.id,
    contactId: w.contact.id,
    ...extra,
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a new ticket as a channel shows it', () => {
  const ticket = {
    id: 't-1',
    number: 42,
    title: 'Login page is down',
    description: 'Nobody can sign in since this morning.',
  };

  it('titles it with its number, and puts the company above the description', () => {
    expect(
      ticketCreatedMessage(
        ticket,
        { connectionId: 'bot', channelId: BOT_CHANNEL },
        'https://support.example.com/main/tickets/everything/t-1',
        { label: 'New ticket · Acme · Ada', color: 0x3e63dd },
      ),
    ).toEqual({
      connectionId: 'bot',
      channelId: BOT_CHANNEL,
      title: '#42 Login page is down',
      content: 'Nobody can sign in since this morning.',
      url: 'https://support.example.com/main/tickets/everything/t-1',
      label: 'New ticket · Acme · Ada',
      color: 0x3e63dd,
    });
  });

  it('names no channel for an older rule without one, no link without an address, and cuts long text', () => {
    const message = ticketCreatedMessage(
      { ...ticket, title: 'x'.repeat(300), description: 'y'.repeat(600) },
      { connectionId: 'hook', channelId: null },
      null,
      { label: 'New ticket', color: 0x3e63dd },
    );
    expect(message).not.toHaveProperty('channelId');
    expect(message).not.toHaveProperty('url');
    expect([...message.title]).toHaveLength(256);
    expect(message.content).toBe(cut('y'.repeat(600), 100));
    expect(whoLine('Acme', null)).toBe('Acme');
    expect(whoLine(' ', ' Ada ')).toBe('Ada');
    expect(whoLine(null, undefined)).toBeNull();
    expect([...cut('字'.repeat(600), 500)]).toHaveLength(500);
    expect(ticketCreatedKey('t-1', 'r-1')).toBe(
      'support.ticketCreated:t-1:r-1',
    );
  });
});

test('declares every route and asks for a session', async ({
  app,
  request,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const [method, path] of [
    ['GET', '/channelNotificationRules'],
    ['POST', '/channelNotificationRules'],
    ['GET', '/channelNotificationRules/r-1'],
    ['PATCH', '/channelNotificationRules/r-1'],
    ['DELETE', '/channelNotificationRules/r-1'],
    ['POST', '/channelNotificationRules/r-1/test'],
    ['GET', '/channelNotificationConnections'],
    ['GET', '/channelNotificationConnections/bot/channels'],
  ] as const)
    expect({
      method,
      path,
      status: (await request(path, { method })).status,
    }).toEqual({ method, path, status: 401 });
});

test('the rules are a supervisor’s settings: listed, added, checked, changed, tested and deleted', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { sent } = fakes(app);
  const { agent, lead } = w;

  // Without the settings item, nothing.
  for (const [method, path] of [
    ['GET', '/channelNotificationRules'],
    ['GET', '/channelNotificationConnections'],
    ['GET', '/channelNotificationConnections/bot/channels'],
    ['POST', '/channelNotificationRules'],
  ] as const)
    expect({
      path,
      status: (
        await send(agent, method, path, method === 'POST' ? {} : undefined)
      ).status,
    }).toEqual({ path, status: 403 });

  // What a rule can post through: the Discord connections, each saying whether it can post now.
  const usable = await send(lead, 'GET', '/channelNotificationConnections');
  expect(usable.status).toBe(200);
  expect(
    (usable.body.data as Body[]).map((one) => [one.id, one.usable]),
  ).toEqual([
    ['bot', true],
    ['quiet-bot', false],
    ['hook', true],
    ['slack', true],
    ['feishu', true],
  ]);
  const channels = await send(
    lead,
    'GET',
    '/channelNotificationConnections/bot/channels',
  );
  expect(channels.body.data).toEqual([
    {
      serverId: 's-1',
      serverName: 'NocoBase',
      channels: [{ id: BOT_CHANNEL, name: 'support' }],
    },
  ]);
  // A Feishu bot's groups, as one entry without a server.
  expect(
    (await send(lead, 'GET', '/channelNotificationConnections/feishu/channels'))
      .body.data,
  ).toEqual([
    {
      serverId: 'feishu',
      serverName: '',
      channels: [{ id: FEISHU_GROUP, name: '支持团队' }],
    },
  ]);
  // A Slack bot's channels, as one entry without a server.
  expect(
    (await send(lead, 'GET', '/channelNotificationConnections/slack/channels'))
      .body.data,
  ).toEqual([
    {
      serverId: 'slack',
      serverName: '',
      channels: [{ id: SLACK_CHANNEL, name: 'support' }],
    },
  ]);
  const quiet = await send(
    lead,
    'GET',
    '/channelNotificationConnections/quiet-bot/channels',
  );
  expect([quiet.status, quiet.body.error.reason]).toEqual([
    400,
    'NOTIFICATIONS_OFF',
  ]);
  expect(
    (await send(lead, 'GET', '/channelNotificationConnections/teams/channels'))
      .body.error.reason,
  ).toBe('CONNECTION_NOT_SUPPORTED');

  // The target is checked: the connection, its platform, its capability and the channel it takes.
  const add = (body: Body) =>
    send(lead, 'POST', '/channelNotificationRules', body);
  for (const [body, status, reason] of [
    [
      { connectionId: 'gone', channelId: BOT_CHANNEL },
      400,
      'CONNECTION_NOT_FOUND',
    ],
    [{ connectionId: 'teams' }, 400, 'CONNECTION_NOT_SUPPORTED'],
    // A Feishu bot posts in a group, a Discord bot in a channel: neither takes the other's.
    [{ connectionId: 'feishu' }, 400, 'CHANNEL_REQUIRED'],
    [
      { connectionId: 'feishu', channelId: BOT_CHANNEL },
      400,
      'CHANNEL_REQUIRED',
    ],
    [{ connectionId: 'bot', channelId: FEISHU_GROUP }, 400, 'CHANNEL_REQUIRED'],
    // A Slack bot posts in a Slack channel only.
    [{ connectionId: 'slack' }, 400, 'CHANNEL_REQUIRED'],
    [
      { connectionId: 'slack', channelId: BOT_CHANNEL },
      400,
      'CHANNEL_REQUIRED',
    ],
    [
      { connectionId: 'bot', channelId: SLACK_CHANNEL },
      400,
      'CHANNEL_REQUIRED',
    ],
    [
      { connectionId: 'quiet-bot', channelId: BOT_CHANNEL },
      400,
      'NOTIFICATIONS_OFF',
    ],
    [{ connectionId: 'bot' }, 400, 'CHANNEL_REQUIRED'],
  ] as const) {
    const refused = await add(body);
    expect({
      body,
      status: refused.status,
      reason: refused.body.error.reason,
    }).toEqual({
      body,
      status,
      reason,
    });
  }
  expect(
    (await add({ connectionId: 'bot', channelId: 'general' })).status,
  ).toBe(400);

  const bot = await add({ connectionId: 'bot', channelId: BOT_CHANNEL });
  expect(bot.status).toBe(201);
  expect(bot.body.data).toMatchObject({
    event: 'ticketCreated',
    connectionId: 'bot',
    channelId: BOT_CHANNEL,
    enabled: true,
    connection: {
      id: 'bot',
      platform: 'discord',
      account: 'bot bot',
    },
  });
  const hook = await add({
    connectionId: 'hook',
    channelId: HOOK_CHANNEL,
    enabled: false,
  });
  expect(hook.status).toBe(201);
  expect(hook.body.data).toMatchObject({
    channelId: HOOK_CHANNEL,
    enabled: false,
  });

  // The same target once.
  for (const body of [
    { connectionId: 'bot', channelId: BOT_CHANNEL },
    { connectionId: 'hook', channelId: HOOK_CHANNEL },
  ]) {
    const again = await add(body);
    expect([again.status, again.body.error.reason]).toEqual([
      409,
      'CHANNEL_NOTIFICATION_RULE_EXISTS',
    ]);
  }
  const other = await add({ connectionId: 'bot', channelId: OTHER_CHANNEL });
  expect(other.status).toBe(201);
  const moved = await send(
    lead,
    'PATCH',
    `/channelNotificationRules/${other.body.data.id}`,
    { channelId: BOT_CHANNEL },
  );
  expect([moved.status, moved.body.error.reason]).toEqual([
    409,
    'CHANNEL_NOTIFICATION_RULE_EXISTS',
  ]);
  // Switched in place; a read-only person sees the list but cannot change it.
  const on = await send(
    lead,
    'PATCH',
    `/channelNotificationRules/${hook.body.data.id}`,
    { enabled: true },
  );
  expect(on.body.data.enabled).toBe(true);
  const list = await send(lead, 'GET', '/channelNotificationRules');
  expect(list.body.data.map((rule: Body) => rule.id)).toEqual([
    bot.body.data.id,
    hook.body.data.id,
    other.body.data.id,
  ]);

  // A test sends one sample message to the rule's target now, and answers how it went.
  const tested = await send(
    lead,
    'POST',
    `/channelNotificationRules/${bot.body.data.id}/test`,
  );
  expect(tested.status).toBe(200);
  expect(tested.body.data).toMatchObject({ status: 'accepted', error: null });
  expect(sent).toHaveBeenCalledTimes(1);
  expect(sent.mock.calls[0]![0]).toMatchObject({
    source: { type: 'channelNotificationRule', referenceId: bot.body.data.id },
    messages: {
      discord: { connectionId: 'bot', channelId: BOT_CHANNEL },
    },
  });
  sent.mockRejectedValueOnce(
    new Error('Notification Channel "discord" is not enabled.'),
  );
  const refusedTest = await send(
    lead,
    'POST',
    `/channelNotificationRules/${hook.body.data.id}/test`,
  );
  expect(refusedTest.body.data).toMatchObject({
    notificationId: null,
    status: 'failed',
    error: { message: 'Notification Channel "discord" is not enabled.' },
  });
  expect(sent.mock.calls[1]![0].messages.discord).toMatchObject({
    connectionId: 'hook',
    channelId: HOOK_CHANNEL,
  });

  // Deleted once.
  const path = `/channelNotificationRules/${other.body.data.id}`;
  expect((await send(lead, 'DELETE', path)).status).toBe(204);
  expect((await send(lead, 'DELETE', path)).status).toBe(404);
  expect((await send(lead, 'POST', `${path}/test`)).status).toBe(404);
});

test('a rule moves to another connection or channel, checked as on create', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  fakes(app);
  const { agent, lead } = w;
  const add = async (body: Body) => {
    const added = await send(lead, 'POST', '/channelNotificationRules', body);
    expect(added.status).toBe(201);
    return added.body.data as Body;
  };
  const bot = await add({ connectionId: 'bot', channelId: BOT_CHANNEL });
  const hook = await add({ connectionId: 'hook', channelId: HOOK_CHANNEL });
  const path = `/channelNotificationRules/${bot.id}`;
  const change = (body: Body, rulePath = path) =>
    send(lead, 'PATCH', rulePath, body);

  // Read one rule; changing one needs update.
  const read = await send(lead, 'GET', path);
  expect([read.status, read.body.data]).toEqual([200, bot]);
  expect(
    (await send(lead, 'GET', '/channelNotificationRules/gone')).body.error
      .reason,
  ).toBe('CHANNEL_NOTIFICATION_RULE_NOT_FOUND');
  expect((await send(agent, 'GET', path)).status).toBe(403);
  expect(
    (await send(agent, 'PATCH', path, { channelId: OTHER_CHANNEL })).status,
  ).toBe(403);

  // The target as it would be is checked as on create; a refused change leaves the rule as it was.
  for (const [body, status, reason] of [
    [{ connectionId: 'gone' }, 400, 'CONNECTION_NOT_FOUND'],
    [
      { connectionId: 'teams', channelId: null },
      400,
      'CONNECTION_NOT_SUPPORTED',
    ],
    [{ connectionId: 'quiet-bot' }, 400, 'NOTIFICATIONS_OFF'],
    [{ channelId: null }, 400, 'CHANNEL_REQUIRED'],
    // The second bot's channel already has a rule for the event.
    [
      { connectionId: 'hook', channelId: HOOK_CHANNEL },
      409,
      'CHANNEL_NOTIFICATION_RULE_EXISTS',
    ],
  ] as const) {
    const refused = await change(body);
    expect({
      body,
      status: refused.status,
      reason: refused.body.error.reason,
    }).toEqual({ body, status, reason });
  }
  // Its own event again is no change.
  expect((await change({ event: 'ticketCreated' })).status).toBe(200);
  expect((await send(lead, 'GET', path)).body.data).toMatchObject({
    connectionId: 'bot',
    channelId: BOT_CHANNEL,
  });
  expect(
    (
      await change(
        { channelId: OTHER_CHANNEL },
        '/channelNotificationRules/gone',
      )
    ).body.error.reason,
  ).toBe('CHANNEL_NOTIFICATION_RULE_NOT_FOUND');

  // Saved as it is: its own target is not a duplicate.
  const same = await change({ connectionId: 'bot', channelId: BOT_CHANNEL });
  expect(same.status).toBe(200);

  // A bot's rule moves to another channel, then to the second bot; the second bot's rule to the first's channel.
  const channel = await change({ channelId: OTHER_CHANNEL });
  expect([channel.status, channel.body.data.channelId]).toEqual([
    200,
    OTHER_CHANNEL,
  ]);
  const toBot = await change(
    { connectionId: 'bot', channelId: BOT_CHANNEL },
    `/channelNotificationRules/${hook.id}`,
  );
  expect(toBot.body.data).toMatchObject({
    connectionId: 'bot',
    channelId: BOT_CHANNEL,
    connection: { id: 'bot', platform: 'discord' },
  });
  const taken = await change({ channelId: BOT_CHANNEL });
  expect([taken.status, taken.body.error.reason]).toEqual([
    409,
    'CHANNEL_NOTIFICATION_RULE_EXISTS',
  ]);
  const toHook = await change({
    connectionId: 'hook',
    channelId: HOOK_CHANNEL,
  });
  expect(toHook.status).toBe(200);
  expect(toHook.body.data).toMatchObject({
    event: 'ticketCreated',
    connectionId: 'hook',
    channelId: HOOK_CHANNEL,
    enabled: true,
    connection: { id: 'hook', platform: 'discord', account: 'Alerts' },
  });
  // Switching it does not check the target again.
  const off = await change({ enabled: false });
  expect([off.status, off.body.data.enabled]).toEqual([200, false]);
});

test('a new ticket is posted once per enabled rule after it commits, and never fails for it', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { sent } = fakes(app);
  const { lead } = w;
  const bot = (
    await send(lead, 'POST', '/channelNotificationRules', {
      connectionId: 'bot',
      channelId: BOT_CHANNEL,
    })
  ).body.data;
  const hook = (
    await send(lead, 'POST', '/channelNotificationRules', {
      connectionId: 'hook',
      channelId: HOOK_CHANNEL,
    })
  ).body.data;
  const group = (
    await send(lead, 'POST', '/channelNotificationRules', {
      connectionId: 'feishu',
      channelId: FEISHU_GROUP,
    })
  ).body.data;
  const toSlack = (
    await send(lead, 'POST', '/channelNotificationRules', {
      connectionId: 'slack',
      channelId: SLACK_CHANNEL,
    })
  ).body.data;
  await send(lead, 'POST', '/channelNotificationRules', {
    connectionId: 'bot',
    channelId: OTHER_CHANNEL,
    enabled: false,
  });

  const created = await newTicket(lead, w);
  expect(created.status).toBe(201);
  const ticket = created.body.data;
  await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(4));
  const calls = sent.mock.calls.map(([input]: any[]) => input);
  expect(calls.map((input: Body) => input.idempotencyKey).sort()).toEqual(
    [
      `support.ticketCreated:${ticket.id}:${bot.id}`,
      `support.ticketCreated:${ticket.id}:${hook.id}`,
      `support.ticketCreated:${ticket.id}:${group.id}`,
      `support.ticketCreated:${ticket.id}:${toSlack.id}`,
    ].sort(),
  );
  // A Slack channel's rule is sent on the `slack` channel, with the event's color as its bar and a button.
  expect(calls.find((input: Body) => input.messages.slack).messages).toEqual({
    slack: {
      connectionId: 'slack',
      channelId: SLACK_CHANNEL,
      title: `#${ticket.number} 登录页打不开`,
      content: '从今天早上开始，所有人都打不开登录页。',
      url: expect.stringMatching(/\/tickets\/everything\//u),
      linkText: '查看工单',
      label: `新工单 · ${w.company.name} · 韩梅梅`,
      color: '#3e63dd',
    },
  });
  // A Feishu group's rule is sent on the `feishu` channel, as a card with the event's color and a button.
  const toGroup = calls.find((input: Body) => input.messages.feishu);
  expect(toGroup.messages).toEqual({
    feishu: {
      connectionId: 'feishu',
      chatId: FEISHU_GROUP,
      title: `#${ticket.number} 登录页打不开`,
      content: '从今天早上开始，所有人都打不开登录页。',
      url: expect.stringMatching(/\/tickets\/everything\//u),
      linkText: '查看工单',
      label: `新工单 · ${w.company.name} · 韩梅梅`,
      color: 'blue',
    },
  });
  const toBot = calls.find((input: Body) => input.messages.discord?.channelId);
  expect(toBot).toMatchObject({
    source: { type: 'ticket', referenceId: ticket.id },
    messages: {
      discord: {
        connectionId: 'bot',
        channelId: BOT_CHANNEL,
        title: `#${ticket.number} 登录页打不开`,
        content: '从今天早上开始，所有人都打不开登录页。',
        label: `新工单 · ${w.company.name} · 韩梅梅`,
        color: 0x3e63dd,
      },
    },
  });
  expect(toBot.messages.discord.url).toMatch(
    new RegExp(`^http://localhost(/[^/]+)?/tickets/everything/${ticket.id}$`),
  );

  // A send that fails is logged; the ticket is created all the same.
  sent.mockClear();
  sent.mockRejectedValue(
    new Error('Notification Channel "discord" is not enabled.'),
  );
  const despite = await newTicket(lead, w, { title: '又一个' });
  expect(despite.status).toBe(201);
  await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(4));

  // Nothing for a ticket created with the flag the demo dataset passes.
  sent.mockClear();
  sent.mockResolvedValue({
    notificationId: 'n',
    idempotencyKey: 'k',
    deduplicated: false,
    status: 'completed',
    deliveries: [],
  });
  const database = resolve<{
    transaction<T>(fn: (c: any) => Promise<T>): Promise<T>;
  }>(app, databaseManagerToken);
  await database.transaction((connection) =>
    createTicket(
      connection,
      resolve(app, lifecycleRuntimeToken),
      {
        title: '演示工单',
        description: null,
        companyId: w.company.id,
        contactId: w.contact.id,
        priority: 'normal',
        tagIds: [],
        ownerId: null,
      },
      lead.user.id,
      { channelNotifications: false, autoAssign: false, agents: false },
    ),
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(sent).not.toHaveBeenCalled();

  // Nothing either once every rule is off.
  for (const rule of [bot, hook, group, toSlack])
    await send(lead, 'PATCH', `/channelNotificationRules/${rule.id}`, {
      enabled: false,
    });
  expect((await newTicket(lead, w, { title: '安静的工单' })).status).toBe(201);
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(sent).not.toHaveBeenCalled();
});

// The events found by time: an SLA breach and a ticket nobody has taken (server/support/channel-notification-sweep.ts).

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const sweep = (
  app: unknown,
  now: Date,
): Promise<ChannelNotificationSweepResult> =>
  resolve<{ sweep(now?: Date): Promise<ChannelNotificationSweepResult> }>(
    app,
    supportChannelNotificationsToken,
  ).sweep(now);

/** What a rule has recorded as sent. */
const sendsOf = async (app: unknown, ruleId: string): Promise<Body[]> =>
  db(app)
    .query.selectFrom('channelNotificationSends')
    .selectAll()
    .where('ruleId', '=', ruleId)
    .orderBy('factKey', 'asc')
    .execute();

/** The notifications sent about `ticketId`, by idempotency key. */
const sentFor = (sent: ReturnType<typeof fakes>['sent'], ticketId: string) =>
  sent.mock.calls
    .map(([input]: any[]) => input)
    .filter((input: Body) => input.source.referenceId === ticketId);

async function rule(session: Session, body: Body): Promise<Body> {
  const added = await send(session, 'POST', '/channelNotificationRules', body);
  expect(added.status).toBe(201);
  return added.body.data as Body;
}

test('an SLA or unassigned rule names its event, and only an unassigned one its minutes', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { sent } = fakes(app);
  const { lead } = w;
  const add = (body: Body) =>
    send(lead, 'POST', '/channelNotificationRules', body);
  for (const [body, reason] of [
    [
      {
        event: 'ticketUnassigned',
        connectionId: 'hook',
        channelId: HOOK_CHANNEL,
      },
      'DELAY_REQUIRED',
    ],
    [
      {
        event: 'ticketUnassigned',
        connectionId: 'hook',
        channelId: HOOK_CHANNEL,
        delayMinutes: null,
      },
      'DELAY_REQUIRED',
    ],
    [
      {
        event: 'ticketUnassigned',
        connectionId: 'hook',
        channelId: HOOK_CHANNEL,
        delayMinutes: 4,
      },
      'DELAY_OUT_OF_RANGE',
    ],
    [
      {
        event: 'ticketUnassigned',
        connectionId: 'hook',
        channelId: HOOK_CHANNEL,
        delayMinutes: 1441,
      },
      'DELAY_OUT_OF_RANGE',
    ],
    [
      {
        event: 'ticketCreated',
        connectionId: 'hook',
        channelId: HOOK_CHANNEL,
        delayMinutes: 30,
      },
      'DELAY_NOT_ALLOWED',
    ],
    [
      {
        event: 'ticketSlaBreached',
        connectionId: 'hook',
        channelId: HOOK_CHANNEL,
        delayMinutes: 30,
      },
      'DELAY_NOT_ALLOWED',
    ],
  ] as const) {
    const refused = await add(body);
    expect({
      body,
      status: refused.status,
      reason: refused.body.error.reason,
    }).toEqual({ body, status: 400, reason });
  }
  for (const body of [
    {
      event: 'ticketUnassigned',
      connectionId: 'hook',
      channelId: HOOK_CHANNEL,
      delayMinutes: 30.5,
    },
    { event: 'ticketAssigned', connectionId: 'hook', channelId: HOOK_CHANNEL },
  ])
    expect((await add(body)).status).toBe(400);

  const unassigned = await rule(lead, {
    event: 'ticketUnassigned',
    connectionId: 'hook',
    channelId: HOOK_CHANNEL,
    delayMinutes: 30,
  });
  expect(unassigned).toMatchObject({
    event: 'ticketUnassigned',
    delayMinutes: 30,
    channelId: HOOK_CHANNEL,
  });
  const sla = await rule(lead, {
    event: 'ticketSlaBreached',
    connectionId: 'bot',
    channelId: BOT_CHANNEL,
  });
  expect(sla).toMatchObject({ event: 'ticketSlaBreached', delayMinutes: null });
  // Each event once per target: the same channel may post new tickets too.
  const created = await rule(lead, {
    connectionId: 'hook',
    channelId: HOOK_CHANNEL,
  });
  expect(created).toMatchObject({ event: 'ticketCreated', delayMinutes: null });
  const list = await send(lead, 'GET', '/channelNotificationRules');
  expect(
    (list.body.data as Body[]).map((one) => [one.event, one.delayMinutes]),
  ).toEqual([
    ['ticketUnassigned', 30],
    ['ticketSlaBreached', null],
    ['ticketCreated', null],
  ]);

  const change = (target: Body, body: Body) =>
    send(lead, 'PATCH', `/channelNotificationRules/${target.id}`, body);
  for (const [target, body, status, reason] of [
    [created, { delayMinutes: 10 }, 400, 'DELAY_NOT_ALLOWED'],
    // A rule that changes to unassigned names its minutes.
    [sla, { event: 'ticketUnassigned' }, 400, 'DELAY_REQUIRED'],
    [unassigned, { delayMinutes: 2 }, 400, 'DELAY_OUT_OF_RANGE'],
    [unassigned, { delayMinutes: null }, 400, 'DELAY_REQUIRED'],
    // The channel already posts new tickets.
    [
      unassigned,
      { event: 'ticketCreated' },
      409,
      'CHANNEL_NOTIFICATION_RULE_EXISTS',
    ],
  ] as const) {
    const refused = await change(target, body);
    expect({
      body,
      status: refused.status,
      reason: refused.body.error.reason,
    }).toEqual({ body, status, reason });
  }
  // A refused change leaves the rule as it was.
  expect(
    (await send(lead, 'GET', `/channelNotificationRules/${unassigned.id}`)).body
      .data,
  ).toMatchObject({ event: 'ticketUnassigned', delayMinutes: 30 });

  const longer = await change(unassigned, { delayMinutes: 60 });
  expect([longer.status, longer.body.data.delayMinutes]).toEqual([200, 60]);
  // Its minutes are kept while it stays unassigned, and dropped with the event.
  const moved = await change(unassigned, { enabled: false });
  expect(moved.body.data).toMatchObject({ delayMinutes: 60, enabled: false });
  const toSla = await change(unassigned, { event: 'ticketSlaBreached' });
  expect([toSla.status, toSla.body.data]).toEqual([
    200,
    expect.objectContaining({ event: 'ticketSlaBreached', delayMinutes: null }),
  ]);
  const toUnassigned = await change(sla, {
    event: 'ticketUnassigned',
    delayMinutes: 45,
  });
  expect(toUnassigned.body.data).toMatchObject({
    event: 'ticketUnassigned',
    delayMinutes: 45,
    connectionId: 'bot',
  });

  // A test says what the rule's event posts.
  const tested = await send(
    lead,
    'POST',
    `/channelNotificationRules/${sla.id}/test`,
  );
  expect(tested.body.data.status).toBe('accepted');
  // In the team's language, Chinese until the agents' working language says otherwise, marked with its event.
  expect(sent.mock.calls.at(-1)![0].messages.discord).toMatchObject({
    title: '测试通知',
    content: '创建 45 分钟后仍无人认领的工单会发到这里。',
    label: '无人认领',
    color: 0xf76b15,
  });
  const agentSettings = await readSetting(db(app), 'agent');
  expect(
    await saveSetting(
      db(app),
      'agent',
      { ...agentSettings.values, workingLanguage: 'en-GB' },
      agentSettings.version,
      lead.user.id,
    ),
  ).toBe('saved');
  await send(lead, 'POST', `/channelNotificationRules/${unassigned.id}/test`);
  expect(sent.mock.calls.at(-1)![0].messages.discord).toMatchObject({
    title: 'Test notification',
    content: 'Tickets that go past an SLA due time will be posted here.',
    label: 'SLA breached',
    color: 0xe5484d,
  });
  // The other tests read the team's language as it ships.
  expect(
    await saveSetting(
      db(app),
      'agent',
      agentSettings.values,
      agentSettings.version + 1,
      lead.user.id,
    ),
  ).toBe('saved');
});

test('an SLA breach is posted once per timer, due time and rule, owned or not, within the lookback', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { sent } = fakes(app);
  const { lead, agent } = w;
  const bot = await rule(lead, {
    event: 'ticketSlaBreached',
    connectionId: 'bot',
    channelId: BOT_CHANNEL,
  });
  const hook = await rule(lead, {
    event: 'ticketSlaBreached',
    connectionId: 'hook',
    channelId: HOOK_CHANNEL,
  });
  const off = await rule(lead, {
    event: 'ticketSlaBreached',
    connectionId: 'bot',
    channelId: OTHER_CHANNEL,
    enabled: false,
  });

  const owned = (await newTicket(lead, w, { title: '超时的工单' })).body.data;
  const ownerless = (await newTicket(lead, w, { title: '没人管的工单' })).body
    .data;
  await db(app)
    .query.updateTable('tickets')
    .set({ ownerId: agent.user.id })
    .where('id', '=', owned.id)
    .execute();
  await db(app)
    .query.updateTable('tickets')
    .set({ ownerId: null })
    .where('id', '=', ownerless.id)
    .execute();
  const firstResponse = async (id: string) =>
    (await send(lead, 'GET', `/tickets/${id}`)).body.data.sla.timers
      .firstResponse;
  const ownedTimer = await firstResponse(owned.id);
  expect(ownedTimer.dueAt).toBeTruthy();
  const due = new Date(ownedTimer.dueAt).getTime();
  const ownerlessDue = new Date(
    (await firstResponse(ownerless.id)).dueAt,
  ).getTime();
  const later = Math.max(due, ownerlessDue);

  // Not before its due time.
  await sweep(app, new Date(Math.min(due, ownerlessDue) - MINUTE));
  expect(sentFor(sent, owned.id)).toEqual([]);
  expect(sentFor(sent, ownerless.id)).toEqual([]);

  // Past it: each enabled rule posts each ticket's breached first response once.
  await sweep(app, new Date(later + MINUTE));
  const forOwned = sentFor(sent, owned.id).filter((input: Body) =>
    input.idempotencyKey.includes(':firstResponse:'),
  );
  expect(forOwned.map((input: Body) => input.idempotencyKey).sort()).toEqual(
    [bot, hook]
      .map((one) =>
        channelNotificationKey(
          'ticketSlaBreached',
          String(one.id),
          `${owned.id}:firstResponse:${ownedTimer.dueAt}`,
        ),
      )
      .sort(),
  );
  const toBot = forOwned.find(
    (input: Body) => input.messages.discord.channelId === BOT_CHANNEL,
  );
  expect(toBot.messages.discord).toMatchObject({
    connectionId: 'bot',
    title: `#${owned.number} 超时的工单`,
    label: `SLA 已超时 · ${w.company.name} · 韩梅梅`,
    color: 0xe5484d,
  });
  const [breach, owner] = toBot.messages.discord.content.split('\n');
  expect(breach).toMatch(/^首次响应已超时（截止 .+）$/u);
  expect(owner).toBe(`负责人：${agent.user.name}`);
  expect(toBot.messages.discord.url).toMatch(
    new RegExp(`/tickets/everything/${owned.id}$`),
  );
  const forOwnerless = sentFor(sent, ownerless.id).filter((input: Body) =>
    input.idempotencyKey.includes(':firstResponse:'),
  );
  expect(forOwnerless).toHaveLength(2);
  expect(forOwnerless[0].messages.discord.content.split('\n')[1]).toBe(
    '无人负责',
  );
  // The disabled rule posts nothing, and records nothing.
  expect(await sendsOf(app, String(off.id))).toEqual([]);
  expect(
    (await sendsOf(app, String(bot.id))).find(
      (row) => row.factKey === `${owned.id}:firstResponse:${ownedTimer.dueAt}`,
    ),
  ).toMatchObject({
    notificationId: notificationIdOf(toBot.idempotencyKey),
  });

  // Never twice across sweeps.
  const count = sent.mock.calls.length;
  await sweep(app, new Date(later + 2 * MINUTE));
  await sweep(app, new Date(later + 10 * MINUTE));
  expect(
    sent.mock.calls
      .slice(count)
      .filter(([input]: any[]) =>
        String(input.idempotencyKey).includes(':firstResponse:'),
      )
      .filter(([input]: any[]) =>
        [owned.id, ownerless.id].includes(input.source.referenceId),
      ),
  ).toEqual([]);

  // A rule switched on more than a day after the due time does not post it.
  await send(lead, 'PATCH', `/channelNotificationRules/${off.id}`, {
    enabled: true,
  });
  await sweep(app, new Date(later + 25 * HOUR));
  expect(
    (await sendsOf(app, String(off.id))).filter((row) =>
      String(row.factKey).includes(':firstResponse:'),
    ),
  ).toEqual([]);

  // A send that fails is logged and stays recorded: it is not tried again.
  const fresh = (await newTicket(lead, w, { title: '发不出去' })).body.data;
  const freshDue = new Date((await firstResponse(fresh.id)).dueAt).getTime();
  sent.mockRejectedValue(new Error('Discord is down.'));
  const failed = await sweep(app, new Date(freshDue + MINUTE));
  expect(failed.failed).toBeGreaterThan(0);
  const recorded = (await sendsOf(app, String(bot.id))).filter((row) =>
    String(row.factKey).startsWith(`${fresh.id}:firstResponse:`),
  );
  expect(recorded).toMatchObject([{ notificationId: null }]);
  sent.mockClear();
  await sweep(app, new Date(freshDue + 2 * MINUTE));
  expect(
    sentFor(sent, fresh.id).filter((input: Body) =>
      input.idempotencyKey.includes(':firstResponse:'),
    ),
  ).toEqual([]);
});

test('a ticket still without an owner is posted once after the rule’s minutes, and a deleted rule takes its records', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { sent } = fakes(app);
  const { lead, agent } = w;
  const unassigned = await rule(lead, {
    event: 'ticketUnassigned',
    connectionId: 'hook',
    channelId: HOOK_CHANNEL,
    delayMinutes: 30,
  });
  // Nothing to do without a rule for these events: no SLA rule here, so no breach is posted.
  const waiting = (await newTicket(lead, w, { title: '等人认领' })).body.data;
  const owned = (await newTicket(lead, w, { title: '有人负责' })).body.data;
  const finished = (await newTicket(lead, w, { title: '已经完成' })).body.data;
  for (const [id, values] of [
    [waiting.id, { ownerId: null }],
    [owned.id, { ownerId: agent.user.id }],
    [finished.id, { ownerId: null, status: 'done' }],
  ] as const)
    await db(app)
      .query.updateTable('tickets')
      .set(values)
      .where('id', '=', id)
      .execute();
  const createdAt = new Date(waiting.createdAt).getTime();
  const posted = () =>
    [waiting, owned, finished].flatMap((ticket) => sentFor(sent, ticket.id));

  await sweep(app, new Date(createdAt + 29 * MINUTE));
  expect(posted()).toEqual([]);
  const result = await sweep(app, new Date(createdAt + 31 * MINUTE));
  expect(result.rules).toBe(1);
  expect(posted()).toHaveLength(1);
  const [message] = posted();
  expect(message).toMatchObject({
    idempotencyKey: channelNotificationKey(
      'ticketUnassigned',
      String(unassigned.id),
      waiting.id,
    ),
    source: { type: 'ticket', referenceId: waiting.id },
    messages: {
      discord: {
        connectionId: 'hook',
        channelId: HOOK_CHANNEL,
        title: `#${waiting.number} 等人认领`,
        content: '创建 30 分钟后仍无人认领',
        label: `无人认领 · ${w.company.name} · 韩梅梅`,
        color: 0xf76b15,
      },
    },
  });
  await sweep(app, new Date(createdAt + 40 * MINUTE));
  await sweep(app, new Date(createdAt + 3 * HOUR));
  expect(posted()).toHaveLength(1);

  // Deleting the rule removes what it recorded.
  expect(await sendsOf(app, String(unassigned.id))).not.toEqual([]);
  expect(
    (await send(lead, 'DELETE', `/channelNotificationRules/${unassigned.id}`))
      .status,
  ).toBe(204);
  expect(await sendsOf(app, String(unassigned.id))).toEqual([]);

  // So do the rules of a deleted connection.
  const again = await rule(lead, {
    event: 'ticketUnassigned',
    connectionId: 'hook',
    channelId: HOOK_CHANNEL,
    delayMinutes: 30,
  });
  await sweep(app, new Date(createdAt + 35 * MINUTE));
  expect(await sendsOf(app, String(again.id))).not.toEqual([]);
  const database = resolve<{
    transaction<T>(fn: (c: any) => Promise<T>): Promise<T>;
  }>(app, databaseManagerToken);
  await database.transaction((connection) =>
    removeRules(connection, { connectionId: 'hook' }),
  );
  expect(await sendsOf(app, String(again.id))).toEqual([]);
  expect(
    (await send(lead, 'GET', `/channelNotificationRules/${again.id}`)).status,
  ).toBe(404);
});
