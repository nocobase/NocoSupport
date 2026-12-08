import { createRequire } from 'node:module';
import path from 'node:path';

import type {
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
import { expect, vi } from 'vitest';

import type { SlackMessageEvent } from '../../server/gateway.js';
import { DefaultSlackService } from '../../server/services/slack.js';
import {
  BOT,
  FakeSlackGateway,
  GOOD_APP,
  GOOD_BOT,
  OWN_TEAM,
} from '../helpers/fake-gateway.js';

// A Slack connection as a messaging channel against a real database, with Slack played by a fake gateway handed in
// through the business's `gateway` hook. The connections and messaging services are stood in for by what the channel
// asks of them.

const test = createDatabaseTest({
  migrations: [
    {
      packageName: '@nocobase/app-plugin-messaging',
      directory: path.join(
        path.dirname(
          createRequire(import.meta.url).resolve(
            '@nocobase/app-plugin-messaging/package.json',
          ),
        ),
        'database/migrations',
      ),
    },
  ],
});

function connectionOf(id: string): OpenConnection {
  const now = new Date();
  return {
    id,
    platform: 'slack',
    name: 'Support',
    enabled: true,
    settings: {},
    identity: {
      userId: BOT,
      name: 'support-bot',
      teamId: OWN_TEAM,
      teamName: 'Our team',
    },
    state: 'ok',
    lastError: null,
    checkedAt: null,
    failures: 0,
    pausedUntil: null,
    capabilities: ['messaging'],
    capabilityChecks: null,
    createdAt: now,
    updatedAt: now,
    secrets: { botToken: GOOD_BOT, appToken: GOOD_APP },
  };
}

function setup(database: DatabaseManager, handler: MessagingHandler) {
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
  const messaging = {
    addChannel: (channel: MessagingChannel) => {
      channel.attach({
        handlers: () => [handler],
        handlerFor: () => handler,
      });
    },
  } as unknown as MessagingService;
  const service = new DefaultSlackService({
    database,
    connections: () => connections,
    messaging: () => messaging,
    logger: { warn: () => undefined },
    options: { socketMode: false },
    attachmentNote: () => Promise.resolve('[file]'),
  });
  const gateways: FakeSlackGateway[] = [];
  service.use({
    gateway: (input) => {
      const gateway = new FakeSlackGateway(input);
      gateways.push(gateway);
      return gateway;
    },
  });
  saved.set('c-1', connectionOf('c-1'));
  const channel = service.channel('c-1');
  let clock = 1700000000;
  const say = async (
    text: string,
    options: Partial<SlackMessageEvent> = {},
  ): Promise<string> => {
    const ts = options.ts ?? `${++clock}.000100`;
    await channel.receive({
      type: 'message',
      channel: 'C1',
      channel_type: 'channel',
      user: 'UCUSTOMER',
      team: 'TCUSTOMER',
      ts,
      text,
      ...options,
    });
    await channel.drain();
    return ts;
  };
  return { service, channel, saved, say, gateways };
}

const inbound = (database: DatabaseManager) =>
  database
    .connection()
    .query.selectFrom('messagingInbound')
    .selectAll()
    .orderBy('createdAt', 'asc')
    .execute();

async function owe(
  database: DatabaseManager,
  values: Record<string, unknown>,
): Promise<string> {
  const id = crypto.randomUUID();
  await database
    .connection()
    .query.insertInto('messagingOutbound')
    .values({
      id,
      platform: 'slack',
      connectionId: 'c-1',
      key: id,
      kind: 'reply',
      chatId: 'C1',
      targetMessageId: 'C1:1.000100',
      content: 'hello',
      state: 'pending',
      attempts: 0,
      nextAttemptAt: new Date(),
      createdAt: new Date(),
      ...values,
    })
    .execute();
  return id;
}

const outbound = async (database: DatabaseManager, id: string) =>
  database
    .connection()
    .query.selectFrom('messagingOutbound')
    .select(['state', 'attempts', 'lastError'])
    .where('id', '=', id)
    .executeTakeFirstOrThrow();

test('stores only what mentions the bot or is written in a bound thread, as its connection', async ({
  database,
}) => {
  const words: string[] = [];
  const { say } = setup(database, {
    subjectType: 'ticket',
    onMessage: (context) => {
      words.push(`${context.words}|${String(context.inbound.fromOwnTenant)}`);
      return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
    },
  });
  await say('just chatting');
  await say(`<@${BOT}> from a bot`, { bot_id: 'B1' });
  await say(`<@${BOT}> edited`, { subtype: 'message_changed' });
  await say(`<@${BOT}> privately`, { channel_type: 'im' });
  expect(await inbound(database)).toEqual([]);

  const root = await say(`<@${BOT}> the printer is down <@UOTHER>`);
  // Slack sends a mention twice, as a message and as a mention: stored once.
  await say(`<@${BOT}> the printer is down <@UOTHER>`, {
    ts: root,
    type: 'app_mention',
  });
  await say('more words', { thread_ts: root, team: OWN_TEAM });
  await say('elsewhere', { thread_ts: '9.9' });
  const rows = await inbound(database);
  expect(rows.map((row) => [row.connectionId, row.messageId])).toEqual([
    ['c-1', `C1:${root}`],
    ['c-1', expect.stringMatching(/^C1:/u)],
  ]);
  expect(words).toEqual([
    'the printer is down @name-UOTHER|false',
    'more words|true',
  ]);
});

test('downloads files under the business policy and says those not kept', async ({
  database,
}) => {
  const got: { words: string; files: string[] }[] = [];
  const { say, service, channel } = setup(database, {
    subjectType: 'ticket',
    onMessage: (context) => {
      got.push({
        words: context.words,
        files: context.files.map((file) => `${file.name}:${file.type}`),
      });
      return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
    },
  });
  const gateway = (await channel.gatewayOf(
    (await channel.app())!,
  )) as FakeSlackGateway;
  gateway.files.set('F1', { bytes: 'a,b', mimeType: 'text/csv' });
  gateway.files.set('F3', { bytes: 'png', mimeType: 'image/png' });
  await say(`<@${BOT}> see files`, {
    subtype: 'file_share',
    files: [
      { id: 'F1', name: 'a.csv', mimetype: 'text/csv', url_private: 'u1' },
      { id: 'F2', name: 'gone.png', url_private: 'u2' },
      // From another workspace: its id alone, named once fetched.
      { id: 'F3' },
    ],
  });
  expect(got.at(-1)).toEqual({
    words: 'see files\n[file]',
    files: ['a.csv:text/csv', 'F3.bin:image/png'],
  });

  // A business policy decides instead: here, one file at most.
  service.use({
    inboundFiles: async (refs, download) => ({
      files: [await download(refs[0]!, 10)],
      refused: refs.slice(1).map((ref) => ({
        name: ref.name ?? ref.fallbackName,
        reason: 'FILES_TOO_MANY',
      })),
    }),
  });
  await say(`<@${BOT}> two`, {
    subtype: 'file_share',
    files: [
      { id: 'F1', name: 'a.csv', url_private: 'u1' },
      { id: 'F3', name: 'b.png', url_private: 'u3' },
    ],
  });
  expect(got.at(-1)).toEqual({
    words: 'two\n[file]',
    files: ['a.csv:text/csv'],
  });
});

test('sends words, then files; refused files are said by the business; permanent errors fail at once', async ({
  database,
}) => {
  const { channel, service, gateways } = setup(database, {
    subjectType: 'ticket',
    onMessage: () => Promise.resolve({ ignore: 'TEST' }),
  });
  service.use({
    outboundText: (text) => text.replace(/!\[[^\]]*\]\([^)]*\)/gu, ''),
    outboundFiles: () =>
      Promise.resolve({
        files: [{ filename: 'steps.txt', bytes: new Uint8Array([1]) }],
        missing: 1,
      }),
    filesNotSent: ({ count }) => Promise.resolve(`${count} not sent`),
  });
  const sent = await owe(database, {
    content: 'Try ![x](attachment://1) this',
  });
  await channel.drain();
  const gateway = gateways.at(-1)!;
  expect(await outbound(database, sent)).toMatchObject({ state: 'sent' });
  expect(gateway.posted.map(({ text }) => text)).toEqual([
    'Try  this',
    '1 not sent',
  ]);
  expect(gateway.uploaded).toEqual([
    { channel: 'C1', threadTs: '1.000100', names: ['steps.txt'] },
  ]);

  gateway.uploadError = 'missing_scope';
  await owe(database, { content: 'again' });
  await channel.drain();
  expect(gateway.posted.slice(2).map(({ text }) => text)).toEqual([
    'again',
    '2 not sent',
  ]);

  gateway.postError = 'is_archived';
  const failed = await owe(database, { content: 'nowhere' });
  await channel.drain();
  expect(await outbound(database, failed)).toMatchObject({
    state: 'failed',
    lastError: 'is_archived',
  });
});

test('the platform checks both tokens and keeps the bot and workspace as identity', async ({
  database,
}) => {
  const { service } = setup(database, {
    subjectType: 'ticket',
    onMessage: () => Promise.resolve({ ignore: 'TEST' }),
  });
  const platform = service.platform();
  expect(platform).toMatchObject({
    id: 'slack',
    secretFields: ['botToken', 'appToken'],
    capabilities: [{ id: 'messaging' }, { id: 'notifications' }],
  });
  // Socket Mode opens only with chat switched on.
  const connect = vi
    .spyOn(service.channel('c-1'), 'connect')
    .mockResolvedValue(undefined);
  await platform.start?.({ ...connectionOf('c-1'), capabilities: [] });
  expect(connect).not.toHaveBeenCalled();
  await platform.start?.(connectionOf('c-1'));
  expect(connect).toHaveBeenCalledOnce();
  expect(await platform.test(connectionOf('c-1'))).toEqual({
    identity: {
      userId: BOT,
      name: 'support-bot',
      teamId: OWN_TEAM,
      teamName: 'Our team',
      channels: [{ id: 'CSUPPORT', name: 'support', private: false }],
    },
  });
  await expect(
    platform.test({ ...connectionOf('c-2'), secrets: { botToken: GOOD_BOT } }),
  ).rejects.toThrow('APP_TOKEN_MISSING');
  await expect(
    service.inspect({ botToken: GOOD_BOT, appToken: 'xapp-bad' }),
  ).rejects.toMatchObject({ code: 'invalid_auth', field: 'appToken' });
  await expect(
    service.inspect({ botToken: 'xoxb-bad', appToken: GOOD_APP }),
  ).rejects.toMatchObject({ code: 'invalid_auth', field: 'botToken' });
});
