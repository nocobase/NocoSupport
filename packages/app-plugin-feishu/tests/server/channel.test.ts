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
import { afterAll, beforeAll, beforeEach, expect, vi } from 'vitest';

import type { FeishuMessageEvent } from '../../server/gateway.js';
import {
  DefaultFeishuService,
  feishuSettingsSchema,
} from '../../server/services/feishu.js';
import {
  BOT,
  GOOD_SECRET,
  startFakeFeishu,
  type FakeFeishu,
} from '../helpers/fake-feishu.js';

// A Feishu connection as a messaging channel against a real database, with Feishu played by a local server. The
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
  ],
});

const OWN = 'tenant_ours';
const CUSTOMER = 'tenant_customer';
const CHAT = 'oc_group';

let feishu: FakeFeishu;
beforeAll(async () => {
  feishu = await startFakeFeishu();
});
afterAll(() => feishu.close());
beforeEach(() => {
  feishu.replyStatus = { code: 0, msg: 'ok' };
  feishu.replies.length = 0;
  feishu.chats.set(CHAT, { name: 'Acme help', external: true });
});

function connectionOf(
  id: string,
  overrides: Partial<OpenConnection> = {},
): OpenConnection {
  const now = new Date();
  return {
    id,
    platform: 'feishu',
    name: 'Support Bot',
    enabled: true,
    settings: { appId: 'cli_test', domain: 'feishu' },
    identity: { userId: BOT, name: 'Support Bot' },
    state: 'ok',
    lastError: null,
    checkedAt: null,
    failures: 0,
    pausedUntil: null,
    capabilities: ['messaging'],
    capabilityChecks: null,
    createdAt: now,
    updatedAt: now,
    secrets: { appSecret: GOOD_SECRET },
    ...overrides,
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
  const service = new DefaultFeishuService({
    database,
    connections: () => connections,
    messaging: () => messaging,
    logger: { warn: () => undefined },
    options: { longConnection: false, baseUrl: feishu.base },
    notes: () =>
      Promise.resolve({
        attachment: '[file]',
        nonText: (type: string) => `[${type}]`,
      }),
  });
  saved.set('c-1', connectionOf('c-1'));
  const channel = service.channel('c-1');
  let n = 0;
  const say = async (
    text: string,
    options: Partial<FeishuMessageEvent> & { mention?: boolean } = {},
  ): Promise<string> => {
    const { mention, ...event } = options;
    const messageId = event.messageId ?? `om_${++n}`;
    await channel.receive({
      tenantKey: OWN,
      senderType: 'user',
      senderOpenId: 'ou_customer',
      senderTenantKey: CUSTOMER,
      messageId,
      rootId: null,
      chatId: CHAT,
      chatType: 'group',
      messageType: 'text',
      content: JSON.stringify({ text: mention ? `@_user_1 ${text}` : text }),
      mentions: mention
        ? [{ key: '@_user_1', openId: BOT, name: 'Support Bot' }]
        : [],
      ...event,
    });
    await channel.drain();
    return messageId;
  };
  return { service, channel, saved, connections, say };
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
      platform: 'feishu',
      connectionId: 'c-1',
      key: id,
      kind: 'reply',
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

test('stores only what mentions the bot or is written in a bound thread, as its connection', async ({
  database,
}) => {
  const words: string[] = [];
  const { say, service } = setup(database, {
    subjectType: 'ticket',
    onMessage: (context) => {
      words.push(`${context.words}|${String(context.inbound.fromOwnTenant)}`);
      return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
    },
  });
  service.use({ chatLocale: () => 'zh-CN' });
  await say('just chatting');
  await say('from a bot', { mention: true, senderType: 'app' });
  expect(await inbound(database)).toEqual([]);

  const root = await say('the printer is down', { mention: true });
  expect((await inbound(database))[0]).toMatchObject({
    platform: 'feishu',
    connectionId: 'c-1',
    messageId: root,
    chatId: CHAT,
    rootMessageId: root,
    state: 'handled',
  });
  // In the bound thread no mention is needed, and a colleague is told by their tenant.
  await say('more', { rootId: root, senderTenantKey: OWN });
  expect(words).toEqual(['the printer is down|false', 'more|true']);
  await expect(
    database
      .connection()
      .query.selectFrom('messagingChats')
      .select(['connectionId', 'name', 'locale'])
      .execute(),
  ).resolves.toEqual([
    { connectionId: 'c-1', name: 'Acme help', locale: 'zh-CN' },
  ]);
});

test('a new topic in a topic group the bot knows is stored without a mention, but not a colleague’s in an external group', async ({
  database,
}) => {
  const { say } = setup(database, {
    subjectType: 'ticket',
    onMessage: () =>
      Promise.resolve({ subject: { type: 'ticket', id: 't-1' } }),
  });
  feishu.chats.set(CHAT, { name: 'Acme topics', external: true, topic: true });
  await say('hello', { mention: true });
  await say('a colleague’s topic', { senderTenantKey: OWN });
  const topic = await say('a new question');
  expect((await inbound(database)).map((row) => row.messageId)).toHaveLength(2);
  expect((await inbound(database)).at(-1)).toMatchObject({ messageId: topic });
});

test('replies as rich text with the business’s images, and says in its words how many files did not go', async ({
  database,
}) => {
  const { channel, service } = setup(database, {
    subjectType: 'ticket',
    onMessage: () =>
      Promise.resolve({ subject: { type: 'ticket', id: 't-1' } }),
  });
  const notices: number[] = [];
  service.use({
    outboundFiles: () =>
      Promise.resolve({
        files: [
          {
            id: 'f-1',
            filename: 'shot.png',
            mimeType: 'image/png',
            bytes: new Uint8Array([1, 2, 3]),
          },
        ],
        missing: 1,
      }),
    filesNotSent: ({ count }) => {
      notices.push(count);
      return Promise.resolve(`${count} not sent`);
    },
  });
  await owe(database, {
    chatId: CHAT,
    targetMessageId: 'om_root',
    content: 'See ![shot](attachment://f-1) here',
    payload: { fileIds: ['f-1', 'f-gone'] },
  });
  await channel.drain();
  expect(notices).toEqual([1]);
  expect(feishu.replies).toHaveLength(2);
  const post = JSON.parse(String(feishu.replies[0]!.body.content)) as {
    zh_cn: { content: { tag: string }[][] };
  };
  expect(post.zh_cn.content.map((line) => line[0]!.tag)).toEqual([
    'md',
    'img',
    'md',
  ]);
  expect(String(feishu.replies[1]!.body.content)).toContain('1 not sent');
});

test('a topic closed in Feishu fails a reply at once, under the business’s code', async ({
  database,
}) => {
  const { channel, service } = setup(database, {
    subjectType: 'ticket',
    onMessage: () =>
      Promise.resolve({ subject: { type: 'ticket', id: 't-1' } }),
  });
  service.use({ topicClosedCode: 'TOPIC_CLOSED' });
  feishu.replyStatus = { code: 230019, msg: 'topic closed' };
  const id = await owe(database, { chatId: CHAT, targetMessageId: 'om_root' });
  await channel.drain();
  await expect(
    database
      .connection()
      .query.selectFrom('messagingOutbound')
      .select(['state', 'lastError'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow(),
  ).resolves.toEqual({ state: 'failed', lastError: 'TOPIC_CLOSED' });
});

test('received files follow the business’s policy, each refused one with why', async ({
  database,
}) => {
  const kept: string[] = [];
  const { say, service } = setup(database, {
    subjectType: 'ticket',
    onMessage: (context) => {
      kept.push(...context.files.map((file) => `${file.name}:${file.type}`));
      return Promise.resolve({
        subject: { type: 'ticket', id: 't-1' },
        refusedFiles: context.refusedFiles,
      });
    },
  });
  service.use({
    filePolicy: () => ({
      maxFiles: 5,
      maxBytes: 4,
      blockedExtensions: [],
    }),
    fileMarker: (key) => `<${key}>`,
  });
  feishu.resources.set('img_a', {
    type: 'image',
    mimeType: 'image/png',
    bytes: new Uint8Array([1, 2]),
  });
  feishu.resources.set('img_big', {
    type: 'image',
    mimeType: 'image/png',
    bytes: new Uint8Array([1, 2, 3, 4, 5, 6]),
  });
  // Far over the limit: the download itself stops, rather than reading it all first.
  feishu.resources.set('img_huge', {
    type: 'image',
    mimeType: 'image/png',
    bytes: new Uint8Array(200 * 1024),
  });
  await say('', {
    mentions: [{ key: '@_user_1', openId: BOT, name: 'Support Bot' }],
    messageType: 'post',
    content: JSON.stringify({
      content: [
        [{ tag: 'at', user_id: BOT, user_name: 'Support Bot' }],
        [{ tag: 'text', text: 'look' }],
        [{ tag: 'img', image_key: 'img_a' }],
        [{ tag: 'img', image_key: 'img_big' }],
        [{ tag: 'img', image_key: 'img_huge' }],
        [{ tag: 'img', image_key: 'img_gone' }],
      ],
    }),
  });
  expect(kept).toEqual([expect.stringMatching(/^image-.*\.png:image\/png$/u)]);
  const [row] = await inbound(database);
  expect(row!.refusedFiles).toEqual([
    { name: expect.stringMatching(/\.png$/u), reason: 'FILE_TOO_LARGE' },
    { name: expect.stringMatching(/\.png$/u), reason: 'FILE_TOO_LARGE' },
    { name: expect.any(String), reason: 'FILE_NOT_FETCHED' },
  ]);
});

test('the platform checks the secret, keeps the bot as identity, and validates settings', async ({
  database,
}) => {
  const { service } = setup(database, {
    subjectType: 'ticket',
    onMessage: () =>
      Promise.resolve({ subject: { type: 'ticket', id: 't-1' } }),
  });
  const platform = service.platform();
  expect(platform).toMatchObject({
    id: 'feishu',
    secretFields: ['appSecret'],
    capabilities: [{ id: 'messaging' }, { id: 'notifications' }],
  });
  // The long connection opens only with chat switched on.
  const connect = vi
    .spyOn(service.channel('c-1'), 'connect')
    .mockResolvedValue(undefined);
  await platform.start?.(connectionOf('c-1', { capabilities: [] }));
  expect(connect).not.toHaveBeenCalled();
  await platform.start?.(connectionOf('c-1'));
  expect(connect).toHaveBeenCalledOnce();
  await expect(platform.test(connectionOf('c-1'))).resolves.toEqual({
    identity: {
      userId: BOT,
      name: 'Support Bot',
      groups: [
        {
          id: 'oc_acme',
          name: 'Acme support',
          avatar: 'https://example.com/acme.png',
        },
      ],
    },
  });
  await expect(
    platform.test(connectionOf('c-1', { secrets: { appSecret: 'bad' } })),
  ).rejects.toMatchObject({ code: '10014' });
  await expect(
    platform.test(connectionOf('c-1', { secrets: {} })),
  ).rejects.toThrow('APP_SECRET_MISSING');
  await expect(
    service.inspect({
      appId: 'cli_test',
      appSecret: GOOD_SECRET,
      domain: 'feishu',
    }),
  ).resolves.toEqual({ openId: BOT, name: 'Support Bot' });
  expect(feishuSettingsSchema.safeParse({ appId: 'cli_x' })).toMatchObject({
    success: true,
    data: { appId: 'cli_x', domain: 'feishu' },
  });
  expect(
    feishuSettingsSchema.safeParse({ appId: 'cli_x', domain: 'other' }).success,
  ).toBe(false);
});
