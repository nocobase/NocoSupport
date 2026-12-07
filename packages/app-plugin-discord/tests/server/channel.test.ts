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
import { afterAll, beforeAll, beforeEach, expect } from 'vitest';

import type { DiscordMessageEvent } from '../../server/gateway.js';
import { DefaultDiscordService } from '../../server/services/discord.js';
import {
  BOT,
  GOOD_TOKEN,
  GUILD,
  NO_INTENT_TOKEN,
  startFakeDiscord,
  type FakeDiscord,
} from '../helpers/fake-discord.js';

// A Discord connection as a messaging channel against a real database, with Discord played by a local server. The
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

const STAFF_ROLE = '100000000000000005';
const CUSTOMER = '100000000000000003';
const COLLEAGUE = '100000000000000004';

let discord: FakeDiscord;
beforeAll(async () => {
  discord = await startFakeDiscord();
});
afterAll(() => discord.close());
beforeEach(() => {
  discord.postError = null;
  discord.rejectFiles = false;
  discord.channelErrors.clear();
});

function connectionOf(
  id: string,
  overrides: Partial<OpenConnection> = {},
): OpenConnection {
  const now = new Date();
  return {
    id,
    platform: 'discord',
    name: 'Support',
    enabled: true,
    settings: { staffRoleIds: [STAFF_ROLE] },
    identity: { userId: BOT, name: 'Support', applicationId: '2' },
    state: 'ok',
    lastError: null,
    checkedAt: null,
    failures: 0,
    pausedUntil: null,
    capabilities: ['messaging'],
    capabilityChecks: null,
    createdAt: now,
    updatedAt: now,
    secrets: { botToken: GOOD_TOKEN },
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
  const service = new DefaultDiscordService({
    database,
    connections: () => connections,
    messaging: () => messaging,
    logger: { warn: () => undefined },
    options: { gateway: true, apiUrl: discord.api },
    attachmentNote: () => Promise.resolve('[file]'),
  });
  saved.set('c-1', connectionOf('c-1'));
  const channel = service.channel('c-1');
  const text = discord.nextId();
  discord.channels.set(text, { name: 'help', type: 0, guild_id: GUILD });
  const say = async (
    content: string,
    options: Partial<DiscordMessageEvent> = {},
  ): Promise<string> => {
    const id = options.id ?? discord.nextId();
    await channel.receive({
      id,
      channel_id: text,
      guild_id: GUILD,
      type: 0,
      author: { id: CUSTOMER, username: 'sam', global_name: 'Sam' },
      member: { nick: 'Sam Nick', roles: [] },
      content,
      mentions: [],
      attachments: [],
      ...options,
    });
    await channel.drain();
    return id;
  };
  return { service, channel, saved, text, say };
}

const mentioning = { mentions: [{ id: BOT, username: 'support-bot' }] };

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
      platform: 'discord',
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
  const { say, text } = setup(database, {
    subjectType: 'ticket',
    onMessage: (context) => {
      words.push(`${context.words}|${String(context.inbound.fromOwnTenant)}`);
      return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
    },
  });
  await say('just chatting');
  await say(`<@${BOT}> from a bot`, {
    ...mentioning,
    author: { id: '9', username: 'other', bot: true },
  });
  await say(`<@${BOT}> from a webhook`, { ...mentioning, webhook_id: '9' });
  await say(`<@${BOT}> joined`, { ...mentioning, type: 7 });
  await say(`<@${BOT}> privately`, { ...mentioning, guild_id: undefined });
  expect(await inbound(database)).toEqual([]);

  const root = await say(`<@${BOT}> the printer is down`, mentioning);
  const [first] = await inbound(database);
  expect(first).toMatchObject({
    platform: 'discord',
    connectionId: 'c-1',
    messageId: `${text}:${root}`,
    chatId: text,
    rootMessageId: root,
    state: 'handled',
  });
  // In the ticket's thread no mention is needed, and a colleague is told by their role.
  await say('more', {
    channel_id: root,
    author: { id: COLLEAGUE, username: 'pat' },
    member: { roles: [STAFF_ROLE] },
  });
  expect(words).toEqual(['the printer is down|false', 'more|true']);
  const chats = await database
    .connection()
    .query.selectFrom('messagingChats')
    .select(['connectionId', 'name', 'external', 'locale'])
    .execute();
  expect(chats).toEqual([
    {
      connectionId: 'c-1',
      name: 'Acme server #help',
      external: expect.anything(),
      locale: 'en-US',
    },
  ]);
});

test('opens the thread named by the business on the first send, sends files, and says which were refused', async ({
  database,
}) => {
  const { service, channel, text } = setup(database, {
    subjectType: 'ticket',
    onMessage: () =>
      Promise.resolve({ subject: { type: 'ticket', id: 't-1' } }),
  });
  const notices: number[] = [];
  service.use({
    outboundFiles: (payload) =>
      Promise.resolve({
        files: (payload as { files?: string[] } | null)?.files?.length
          ? [
              {
                filename: 'guide.txt',
                bytes: new TextEncoder().encode('steps'),
              },
            ]
          : [],
        missing: (payload as { missing?: number } | null)?.missing ?? 0,
      }),
    filesNotSent: ({ count }) => {
      notices.push(count);
      return Promise.resolve(`${count} file(s) not sent`);
    },
  });
  const message = discord.nextId();
  const first = await owe(database, {
    chatId: text,
    targetMessageId: message,
    payload: JSON.stringify({ threadName: '#7 Printer' }),
  });
  await channel.drain();
  expect(await outbound(database, first)).toMatchObject({ state: 'sent' });
  expect(discord.started.at(-1)).toEqual({
    channel: text,
    message,
    name: '#7 Printer',
  });
  expect(discord.posted.at(-1)).toMatchObject({
    channel: message,
    content: 'hello',
  });

  await owe(database, {
    chatId: text,
    targetMessageId: message,
    payload: JSON.stringify({ files: ['f'], missing: 1 }),
  });
  await channel.drain();
  const [withFile, notice] = discord.posted.slice(-2);
  expect(withFile.rawFiles).toContain('guide.txt');
  expect(notice.content).toBe('1 file(s) not sent');

  discord.rejectFiles = true;
  await owe(database, {
    chatId: text,
    targetMessageId: message,
    payload: JSON.stringify({ files: ['f'] }),
  });
  await channel.drain();
  expect(discord.posted.at(-2)?.content).toBe('hello');
  expect(discord.posted.at(-1)?.content).toBe('1 file(s) not sent');
  expect(notices).toEqual([1, 1]);
});

test('a failure is retried, and one retrying cannot change fails at once', async ({
  database,
}) => {
  const { channel, text } = setup(database, {
    subjectType: 'ticket',
    onMessage: () =>
      Promise.resolve({ subject: { type: 'ticket', id: 't-1' } }),
  });
  const thread = discord.nextId();
  discord.channels.set(thread, {
    name: 'thread',
    type: 11,
    guild_id: GUILD,
    parent_id: text,
  });
  discord.postError = { status: 500, code: 0 };
  const retried = await owe(database, {
    chatId: text,
    targetMessageId: thread,
  });
  await channel.drain();
  expect(await outbound(database, retried)).toMatchObject({
    state: 'pending',
    attempts: 1,
    lastError: 'UNREACHABLE',
  });
  discord.postError = { status: 403, code: 50013 };
  const refused = await owe(database, {
    chatId: text,
    targetMessageId: thread,
  });
  await channel.drain();
  expect(await outbound(database, refused)).toMatchObject({
    state: 'failed',
    lastError: '50013',
  });
});

test('downloads a message’s files under the business’s policy, or its own limit without one', async ({
  database,
}) => {
  const received: string[][] = [];
  const { service, say } = setup(database, {
    subjectType: 'ticket',
    onMessage: ({ files, refusedFiles }) => {
      received.push([
        ...files.map((file) => file.name),
        ...refusedFiles.map((file) => `${file.name}:${file.reason}`),
      ]);
      return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
    },
  });
  const attachments = [
    {
      url: `${discord.api}/v10/download/photo.png`,
      filename: 'photo.png',
      content_type: 'image/png',
      size: 4,
    },
    {
      url: 'https://evil.example.test/private',
      filename: 'bad.png',
      size: 4,
    },
    {
      url: `${discord.api}/v10/download/photo.png`,
      filename: 'large.png',
      size: 1024 * 1024 * 1024,
    },
  ];
  await say(`<@${BOT}> files`, { ...mentioning, attachments });
  expect(received.at(-1)).toEqual([
    'photo.png',
    'bad.png:FILE_NOT_FETCHED',
    'large.png:FILE_TOO_LARGE',
  ]);
  service.use({
    inboundFiles: (refs) =>
      Promise.resolve({
        files: [],
        refused: refs.map((ref) => ({ name: ref.name, reason: 'BLOCKED' })),
      }),
  });
  await say(`<@${BOT}> again`, {
    ...mentioning,
    attachments: [attachments[0]],
  });
  expect(received.at(-1)).toEqual(['photo.png:BLOCKED']);
});

test('the connection platform tests a token, opens and closes the Gateway, and the business may stand in a gateway', async ({
  database,
}) => {
  const { service, channel, saved } = setup(database, {
    subjectType: 'ticket',
    onMessage: () =>
      Promise.resolve({ subject: { type: 'ticket', id: 't-1' } }),
  });
  const platform = service.platform();
  expect(platform).toMatchObject({
    id: 'discord',
    secretFields: ['botToken'],
    // Both on for a new connection: nothing posts until a business names the connection as a target.
    capabilities: [{ id: 'messaging' }, { id: 'notifications' }],
  });
  expect(platform.capabilities?.every((one) => one.default !== false)).toBe(
    true,
  );
  expect(
    platform.settingsSchema?.safeParse({ staffRoleIds: ['staff'] }).success,
  ).toBe(false);
  expect(platform.settingsSchema?.parse({})).toEqual({ staffRoleIds: [] });
  expect(await platform.test(connectionOf('c-1'))).toEqual({
    identity: {
      userId: BOT,
      name: 'Support',
      applicationId: '100000000000000002',
      readsMessages: true,
      // Where the bot has been added, read on the same test.
      servers: [{ id: GUILD, name: 'Acme server', icon: 'a1b2c3' }],
    },
  });
  await expect(
    platform.test(
      connectionOf('c-1', { secrets: { botToken: NO_INTENT_TOKEN } }),
    ),
  ).rejects.toThrow('DISCORD_INTENT_MISSING');
  // Only chat reads what people write: a bot that only posts notifications needs no Message Content intent.
  expect(
    await platform.test(
      connectionOf('c-1', {
        capabilities: ['notifications'],
        secrets: { botToken: NO_INTENT_TOKEN },
      }),
    ),
  ).toMatchObject({ identity: { readsMessages: false } });
  await expect(
    platform.test(connectionOf('c-1', { secrets: {} })),
  ).rejects.toThrow('BOT_TOKEN_MISSING');

  await platform.start?.(connectionOf('c-1'));
  await expect.poll(() => channel.connectionStatus.state).toBe('connected');
  await platform.stop?.('c-1');
  expect(channel.connectionStatus.state).toBe('off');
  // With chat switched off the Gateway stays closed, notifications on or not.
  await platform.start?.(connectionOf('c-1', { capabilities: [] }));
  expect(channel.connectionStatus.state).toBe('off');
  await platform.start?.(
    connectionOf('c-1', { capabilities: ['notifications'] }),
  );
  expect(channel.connectionStatus.state).toBe('off');
  // A connection without a token opens nothing and is not an error.
  saved.set('c-1', connectionOf('c-1', { secrets: {} }));
  await channel.connect();
  expect(channel.connectionStatus).toEqual({ state: 'off', error: null });

  expect(
    await await service.client('c-1').catch((e: Error) => e),
  ).toBeInstanceOf(Error);
  saved.set('c-1', connectionOf('c-1'));
  expect((await (await service.client('c-1')).bot()).userId).toBe(BOT);

  const asked: (string | null)[] = [];
  service.use({
    gateway: (input) => {
      asked.push(input.name);
      return undefined;
    },
  });
  expect((await service.inspect(GOOD_TOKEN, { name: 'Bot' })).userId).toBe(BOT);
  expect(asked).toEqual(['Bot']);
});
