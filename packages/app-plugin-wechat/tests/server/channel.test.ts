import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
import { afterAll, beforeAll, beforeEach, expect } from 'vitest';

import { encrypt, signature } from '../../server/crypto.js';
import { DefaultWechatService } from '../../server/services/wechat.js';
import {
  CORP,
  OPEN_KF,
  SECRET,
  startFakeWecom,
  type FakeWecom,
} from '../helpers/fake-wecom.js';

// A WeCom connection as a messaging channel against a real database, with WeCom played by a local server. The
// connections and messaging services are stood in for by what the channel asks of them.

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
    {
      packageName: '@nocobase/app-plugin-wechat',
      directory: fileURLToPath(
        new URL('../../database/migrations', import.meta.url),
      ),
    },
  ],
});

const TOKEN = 'callback-token';
const KEY = 'a'.repeat(43);
const CUSTOMER = 'wm-customer';
const CHAT = `${OPEN_KF}:${CUSTOMER}`;

let wecom: FakeWecom;
beforeAll(async () => {
  wecom = await startFakeWecom();
});
afterAll(() => wecom.close());
beforeEach(() => {
  wecom.queue = [];
  wecom.sendError = null;
});

let clock = Math.floor(Date.now() / 1000) + 60;
const message = (content: string, overrides: Record<string, unknown> = {}) => ({
  msgid: `m-${crypto.randomUUID()}`,
  open_kfid: OPEN_KF,
  external_userid: CUSTOMER,
  send_time: ++clock,
  origin: 3,
  msgtype: 'text',
  text: { content },
  ...overrides,
});

function setup(database: DatabaseManager, handler: MessagingHandler) {
  const now = new Date(Date.now() - 1000);
  const connection: OpenConnection = {
    id: 'c-1',
    platform: 'wechat',
    name: 'WeCom',
    enabled: true,
    settings: { corpId: CORP },
    identity: { corpId: CORP },
    state: 'ok',
    lastError: null,
    checkedAt: null,
    failures: 0,
    pausedUntil: null,
    capabilities: ['messaging'],
    capabilityChecks: null,
    createdAt: now,
    updatedAt: now,
    secrets: { appSecret: SECRET, callbackToken: TOKEN, encodingAesKey: KEY },
  };
  const connections = {
    canSeal: true,
    get: (id: string) => {
      if (id !== connection.id) return Promise.resolve(undefined);
      const { secrets: _secrets, ...record } = connection;
      return Promise.resolve(record as ConnectionRecord);
    },
    open: (id: string) =>
      Promise.resolve(id === connection.id ? connection : undefined),
    list: () => Promise.resolve([connection]),
  } as unknown as ConnectionsService;
  const messaging = {
    addChannel: (channel: MessagingChannel) => {
      channel.attach({
        handlers: () => [handler],
        handlerFor: () => handler,
      });
    },
  } as unknown as MessagingService;
  const service = new DefaultWechatService({
    database,
    connections: () => connections,
    messaging: () => messaging,
    logger: { warn: () => undefined },
    options: { apiBase: wecom.base },
    nonTextNote: (_locale, type) => Promise.resolve(`[${type}]`),
  });
  return { service, channel: service.channel('c-1'), connection };
}

const handled: MessagingHandler = {
  subjectType: 'ticket',
  onMessage: (context) =>
    Promise.resolve({ subject: { type: 'ticket', id: `t-${context.words}` } }),
};

const inbound = (database: DatabaseManager) =>
  database
    .connection()
    .query.selectFrom('messagingInbound')
    .selectAll()
    .orderBy('createdAt', 'asc')
    .execute();

test('a callback is kept only when signed and encrypted for the connection, and handling it fetches by cursor', async ({
  database,
}) => {
  const { service, connection } = setup(database, handled);
  const webhook = service.platform().webhook!;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const event = `<xml><Event>kf_msg_or_event</Event><Token>tk</Token><OpenKfId>${OPEN_KF}</OpenKfId></xml>`;
  const request = (corp = CORP, sign?: string, token = TOKEN) => {
    const encrypted = encrypt(KEY, event, corp);
    const query = new URLSearchParams({
      msg_signature: sign ?? signature(token, timestamp, '2', encrypted),
      timestamp,
      nonce: '2',
    });
    return {
      headers: {},
      body: `<xml><Encrypt><![CDATA[${encrypted}]]></Encrypt></xml>`,
      url: `http://localhost/webhooks/wechat?${query.toString()}`,
    };
  };
  await expect(
    webhook.verify(request(CORP, '0'.repeat(40)), connection),
  ).rejects.toThrow();
  await expect(webhook.verify(request('other'), connection)).rejects.toThrow();
  await expect(
    webhook.verify(request(CORP, undefined, ''), {
      ...connection,
      secrets: { appSecret: SECRET, encodingAesKey: KEY },
    }),
  ).rejects.toThrow();
  const good = request();
  await expect(webhook.verify(good, connection)).resolves.toMatchObject({
    externalId: `${OPEN_KF}:tk`,
    respond: { body: '' },
  });

  // With chat switched off a callback is answered and not stored, and one stored before fetches nothing.
  const off = { ...connection, capabilities: [] };
  await expect(webhook.verify(good, off)).resolves.toEqual({
    skip: true,
    respond: { body: '' },
  });
  const syncs = wecom.syncs.length;
  await webhook.handle(
    {
      id: 'e-0',
      connectionId: 'c-1',
      externalId: null,
      headers: {},
      body: good.body,
      attempts: 0,
      receivedAt: new Date(),
    },
    off,
  );
  expect(wecom.syncs).toHaveLength(syncs);

  const first = message('the printer is down');
  const old = message('before connecting', { send_time: 1000 });
  const receptionist = message('from the client', { origin: 5 });
  wecom.queue = [old, receptionist, first];
  await webhook.handle(
    {
      id: 'e-1',
      connectionId: 'c-1',
      externalId: null,
      headers: {},
      body: good.body,
      attempts: 0,
      receivedAt: new Date(),
    },
    connection,
  );
  expect(wecom.syncs.at(-2)).toMatchObject({ open_kfid: OPEN_KF, token: 'tk' });
  const rows = await inbound(database);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    platform: 'wechat',
    connectionId: 'c-1',
    messageId: first.msgid,
    chatId: CHAT,
  });
  const cursor = await database
    .connection()
    .query.selectFrom('wechatCursors')
    .select(['connectionId', 'openKfId', 'cursor'])
    .executeTakeFirstOrThrow();
  expect(cursor).toMatchObject({ connectionId: 'c-1', openKfId: OPEN_KF });
  // The next fetch starts where the last stopped.
  await service.syncAll();
  expect(wecom.syncs.at(-1)?.cursor).toBe(cursor.cursor);
  // The address check answers only its own connection's signature.
  const echo = encrypt(KEY, 'echo-1', CORP);
  await expect(
    service.verifyAddress('c-1', {
      signature: signature(TOKEN, timestamp, '2', echo),
      timestamp,
      nonce: '2',
      echostr: echo,
    }),
  ).resolves.toBe('echo-1');
  await expect(
    service.verifyAddress('c-1', {
      signature: '0'.repeat(40),
      timestamp,
      nonce: '2',
      echostr: echo,
    }),
  ).resolves.toBeNull();
});

test('a message continues the chat’s thread unless the business says otherwise, and words stand for a message without them', async ({
  database,
}) => {
  const subjects: string[] = [];
  const { service, channel } = setup(database, {
    subjectType: 'ticket',
    onMessage: (context) => {
      subjects.push(context.words);
      return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
    },
  });
  const sticker = message('', { msgtype: 'location', text: undefined });
  wecom.queue = [message('one'), message('two'), sticker];
  await channel.sync(OPEN_KF);
  await channel.drain();
  const rows = await inbound(database);
  expect(new Set(rows.map((row) => row.subjectId))).toEqual(new Set(['t-1']));
  expect(subjects).toEqual(['one', 'two', '[location]']);
  const threads = await database
    .connection()
    .query.selectFrom('messagingThreads')
    .select('rootMessageId')
    .execute();
  expect(threads).toHaveLength(1);

  service.use({ rootOf: ({ messageId }) => Promise.resolve(messageId) });
  wecom.queue = [message('three')];
  await channel.sync(OPEN_KF);
  await channel.drain();
  expect(
    await database
      .connection()
      .query.selectFrom('messagingThreads')
      .select('rootMessageId')
      .execute(),
  ).toHaveLength(2);
});

test('replies keep WeChat’s rules: plain text, five messages, 48 hours, and a refusal is permanent', async ({
  database,
}) => {
  const { channel } = setup(database, handled);
  wecom.queue = [message('hello')];
  await channel.sync(OPEN_KF);
  await channel.drain();
  expect(await channel.messagesLeft(CHAT)).toBe(5);
  const owe = async (content: string) => {
    const id = crypto.randomUUID();
    await database
      .connection()
      .query.insertInto('messagingOutbound')
      .values({
        id,
        platform: 'wechat',
        connectionId: 'c-1',
        key: id,
        kind: 'reply',
        chatId: CHAT,
        targetMessageId: CHAT,
        content,
        state: 'pending',
        attempts: 0,
        nextAttemptAt: new Date(),
        createdAt: new Date(),
      })
      .execute();
    await channel.drain();
    return database
      .connection()
      .query.selectFrom('messagingOutbound')
      .select(['state', 'lastError'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
  };
  expect(await owe('**please** see [the guide](https://e.test)')).toMatchObject(
    { state: 'sent' },
  );
  expect(wecom.sent.at(-1)).toMatchObject({
    touser: CUSTOMER,
    open_kfid: OPEN_KF,
    text: { content: 'please see the guide (https://e.test)' },
  });
  expect(await channel.messagesLeft(CHAT)).toBe(4);
  for (let index = 0; index < 4; index++) await owe(`reply ${index}`);
  expect(await owe('one too many')).toMatchObject({
    state: 'failed',
    lastError: 'TOO_MANY_MESSAGES',
  });
  wecom.queue = [message('again')];
  await channel.sync(OPEN_KF);
  await channel.drain();
  wecom.sendError = 95018;
  expect(await owe('refused')).toMatchObject({
    state: 'failed',
    lastError: '95018',
  });
  wecom.sendError = null;
  await database
    .connection()
    .query.updateTable('messagingInbound')
    .set({ createdAt: new Date(Date.now() - 49 * 60 * 60_000) })
    .where('chatId', '=', CHAT)
    .execute();
  expect(await owe('late')).toMatchObject({
    state: 'failed',
    lastError: 'WINDOW_CLOSED',
  });
});

test('the platform tests the credentials and refuses a wrong secret', async ({
  database,
}) => {
  const { service, connection } = setup(database, handled);
  await expect(service.platform().test(connection)).resolves.toEqual({
    identity: { corpId: CORP, accounts: 1 },
  });
  await expect(
    service.inspect({ corpId: CORP, appSecret: 'wrong' }),
  ).rejects.toMatchObject({ code: '40001' });
});

test('a deleted connection leaves none of its cursors behind, and another keeps its own', async ({
  database,
}) => {
  const { service } = setup(database, handled);
  const root = database.connection();
  for (const connectionId of ['c-1', 'c-2'])
    await root.query
      .insertInto('wechatCursors')
      .values({
        id: `row-${connectionId}`,
        connectionId,
        openKfId: 'wk_1',
        cursor: 'next',
        updatedAt: new Date(),
      })
      .execute();
  service.removeChannel('c-1');
  await service.forget('c-1');
  await expect(
    root.query.selectFrom('wechatCursors').select('connectionId').execute(),
  ).resolves.toEqual([{ connectionId: 'c-2' }]);
});
