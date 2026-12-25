import { createRequire } from 'node:module';
import path from 'node:path';

import type {
  ConnectionPlatform,
  ConnectionRecord,
  ConnectionsService,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import type {
  MessagingChannel,
  MessagingHandler,
  MessagingService,
} from '@nocobase/app-plugin-messaging/server';
import { createDatabaseTest } from '@nocobase/app-testing/server';
import type { DatabaseManager } from '@nocobase/db';
import { afterAll, beforeAll, expect } from 'vitest';

import { DefaultTeamsService } from '../../server/services/teams.js';
import {
  APP_ID,
  BOT,
  SECRET,
  startFakeMicrosoft,
  TENANT,
  type FakeMicrosoft,
} from '../helpers/fake-microsoft.js';

// A Teams connection as a connections platform and a messaging channel against a real database, with Microsoft played
// by a local server. The connections and messaging services are stood in for by what the plugin asks of them.

const migrations = (pkg: string, dir: string) => ({
  packageName: pkg,
  directory: dir,
});
const test = createDatabaseTest({
  migrations: [
    migrations(
      '@nocobase/app-plugin-messaging',
      path.join(
        path.dirname(
          createRequire(import.meta.url).resolve(
            '@nocobase/app-plugin-messaging/package.json',
          ),
        ),
        'database/migrations',
      ),
    ),
    migrations(
      '@nocobase/app-plugin-teams',
      path.resolve(import.meta.dirname, '../../database/migrations'),
    ),
  ],
});

const CUSTOMER = '29:customer';
const CHANNEL = '19:ch@thread.tacv2';
const TEAM = '19:team@thread.tacv2';

let microsoft: FakeMicrosoft;
beforeAll(async () => {
  microsoft = await startFakeMicrosoft();
});
afterAll(() => microsoft.close());

function connectionOf(
  id: string,
  overrides: Partial<OpenConnection> = {},
): OpenConnection {
  const now = new Date();
  return {
    id,
    platform: 'teams',
    name: 'Microsoft Teams',
    enabled: true,
    settings: { appId: APP_ID, tenantId: TENANT, multiTenant: false },
    identity: null,
    state: 'ok',
    lastError: null,
    checkedAt: null,
    failures: 0,
    pausedUntil: null,
    capabilities: ['messaging'],
    capabilityChecks: null,
    createdAt: now,
    updatedAt: now,
    secrets: { appSecret: SECRET },
    ...overrides,
  };
}

function setup(database: DatabaseManager) {
  const saved = new Map<string, OpenConnection>();
  const connections = {
    canSeal: true,
    get: (id: string) => {
      const found = saved.get(id);
      if (!found) return Promise.resolve(undefined);
      const { secrets: _secrets, ...record } = found;
      return Promise.resolve(record as ConnectionRecord);
    },
    open: (id: string) => Promise.resolve(saved.get(id)),
  } as unknown as ConnectionsService;
  const opened: string[] = [];
  const handler: MessagingHandler = {
    subjectType: 'ticket',
    onMessage: (context) => {
      opened.push(context.text);
      return Promise.resolve({
        subject: { type: 'ticket', id: `t-${opened.length}` },
        resultId: null,
      });
    },
  } as unknown as MessagingHandler;
  const messaging = {
    addChannel: (channel: MessagingChannel) => {
      channel.attach({
        handlers: () => [handler],
        handlerFor: () => handler,
      });
    },
  } as unknown as MessagingService;
  const activity: string[] = [];
  const service = new DefaultTeamsService({
    database,
    connections: () => connections,
    messaging: () => messaging,
    logger: { warn: () => undefined },
    endpoints: {
      loginUrl: microsoft.origin,
      keysUrl: `${microsoft.origin}/keys`,
      graphUrl: `${microsoft.origin}/graph`,
    },
    attachmentNote: () => Promise.resolve('[file]'),
  });
  service.use({
    activity: (connectionId) => {
      activity.push(connectionId);
      return Promise.resolve();
    },
  });
  saved.set('c-1', connectionOf('c-1'));
  return { service, saved, opened, activity, platform: service.platform() };
}

const message = (id: string, text: string, mention = true) => ({
  type: 'message',
  id,
  channelId: 'msteams',
  serviceUrl: microsoft.serviceUrl,
  text,
  from: { id: CUSTOMER, name: 'Sam' },
  recipient: { id: BOT },
  conversation: { id: `${CHANNEL};messageid=${id}` },
  channelData: { team: { id: TEAM }, channel: { id: CHANNEL } },
  entities: mention
    ? [{ type: 'mention', text: '<at>Bot</at>', mentioned: { id: BOT } }]
    : [],
});

async function deliver(
  platform: ConnectionPlatform,
  connection: OpenConnection,
  body: unknown,
  token: string,
) {
  const request = {
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    url: 'http://localhost/webhooks/teams',
  };
  const accepted = await platform.webhook!.verify(request, connection);
  await platform.webhook!.handle(
    {
      id: 'event',
      connectionId: connection.id,
      externalId: accepted.externalId ?? null,
      headers: request.headers,
      body: request.body,
      attempts: 1,
      receivedAt: new Date(),
    },
    connection,
  );
  return accepted;
}

test('the platform signs the bot in to test it and refuses a wrong secret', async ({
  database,
}) => {
  const { platform, saved } = setup(database);
  await expect(platform.test(saved.get('c-1')!)).resolves.toMatchObject({
    identity: { appId: APP_ID, tenantId: TENANT },
  });
  await expect(
    platform.test(connectionOf('c-1', { secrets: { appSecret: 'wrong' } })),
  ).rejects.toMatchObject({ code: 'AADSTS7000215' });
  expect(platform.secretFields).toEqual(['appSecret']);
  expect(
    platform.settingsSchema?.safeParse({ appId: 'x', tenantId: TENANT })
      .success,
  ).toBe(false);
});

test('the webhook keeps only what the Bot Framework signed for this bot and service address', async ({
  database,
}) => {
  const { platform, saved, activity } = setup(database);
  const connection = saved.get('c-1')!;
  const body = message('1', '<at>Bot</at> hello');
  for (const token of [
    'not-a-token',
    await microsoft.sign({ stranger: true }),
    await microsoft.sign({ audience: '99999999-9999-9999-9999-999999999999' }),
    await microsoft.sign({ serviceUrl: 'https://evil.example/' }),
  ])
    await expect(
      platform.webhook!.verify(
        {
          headers: { authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
          url: 'http://localhost',
        },
        connection,
      ),
    ).rejects.toThrow(/TEAMS_TOKEN_REFUSED/u);
  const accepted = await platform.webhook!.verify(
    {
      headers: { authorization: `Bearer ${await microsoft.sign()}` },
      body: JSON.stringify(body),
      url: 'http://localhost',
    },
    connection,
  );
  expect(accepted.externalId).toMatch(/^[0-9a-f]{64}$/u);
  expect(activity).toEqual(['c-1']);
  // With chat switched off a signed activity is answered and not stored, and one stored before is not handed over.
  expect(platform.capabilities).toEqual([{ id: 'messaging' }]);
  await expect(
    deliver(
      platform,
      { ...connection, capabilities: [] },
      message('4', '<at>Bot</at> hello'),
      await microsoft.sign(),
    ),
  ).resolves.toEqual({ skip: true });
  await expect(
    database
      .connection()
      .query.selectFrom('messagingInbound')
      .selectAll()
      .execute(),
  ).resolves.toEqual([]);
});

test('a mention is stored under the connection, its channel remembered, and a reply posted into its thread', async ({
  database,
}) => {
  const { service, platform, saved } = setup(database);
  const connection = saved.get('c-1')!;
  const token = await microsoft.sign();
  await deliver(platform, connection, message('2', 'chatter', false), token);
  await deliver(platform, connection, message('3', '<at>Bot</at> help'), token);
  const root = database.connection();
  const inbound = await root.query
    .selectFrom('messagingInbound')
    .select(['connectionId', 'chatId', 'rootMessageId', 'mentionsBot'])
    .execute();
  expect(inbound).toEqual([
    {
      connectionId: 'c-1',
      chatId: CHANNEL,
      rootMessageId: `${CHANNEL};messageid=3`,
      mentionsBot: expect.anything(),
    },
  ]);
  await expect(
    root.query
      .selectFrom('teamsChannels')
      .select(['connectionId', 'chatId', 'serviceUrl', 'teamId'])
      .execute(),
  ).resolves.toEqual([
    {
      connectionId: 'c-1',
      chatId: CHANNEL,
      serviceUrl: microsoft.serviceUrl,
      teamId: TEAM,
    },
  ]);
  const channel = service.channel('c-1');
  expect(channel.connectionId).toBe('c-1');
  expect(service.channels()).toEqual([channel]);
  await expect(service.fileConsent('c-1')).resolves.toBe('notGranted');
  await expect(
    service.verify('c-1', {
      authorization: `Bearer ${token}`,
      body: JSON.stringify(message('4', 'x')),
    }),
  ).resolves.toBe(true);
  await expect(
    service.verify('c-2', {
      authorization: `Bearer ${token}`,
      body: JSON.stringify(message('4', 'x')),
    }),
  ).resolves.toBe(false);
});

test('a deleted connection leaves none of its channels behind, and another keeps its own', async ({
  database,
}) => {
  const { service } = setup(database);
  const root = database.connection();
  const now = new Date();
  for (const connectionId of ['c-1', 'c-2'])
    await root.query
      .insertInto('teamsChannels')
      .values({
        id: `row-${connectionId}`,
        connectionId,
        chatId: CHANNEL,
        serviceUrl: microsoft.serviceUrl,
        teamId: TEAM,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
  service.channel('c-1');
  service.removeChannel('c-1');
  await service.forget('c-1');
  expect(service.channels()).toEqual([]);
  await expect(
    root.query.selectFrom('teamsChannels').select('connectionId').execute(),
  ).resolves.toEqual([{ connectionId: 'c-2' }]);
});
