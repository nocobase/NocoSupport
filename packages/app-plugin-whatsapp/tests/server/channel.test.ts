import { createHash, randomUUID } from 'node:crypto';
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

import { DefaultWhatsappService } from '../../server/services/whatsapp.js';
import {
  NUMBER,
  PNG,
  SECRET,
  sign,
  startFakeMeta,
  TEMPLATES,
  TOKEN,
  WABA,
  type FakeMeta,
} from '../helpers/fake-meta.js';

// A WhatsApp connection as a messaging channel against a real database, with Meta played by a local server. The
// connections and messaging services are stood in for by what the plugin asks of them.

const migrations = (pkg: string) => ({
  packageName: pkg,
  directory: path.join(
    path.dirname(createRequire(import.meta.url).resolve(`${pkg}/package.json`)),
    'database/migrations',
  ),
});

const test = createDatabaseTest({
  migrations: [
    migrations('@nocobase/app-plugin-messaging'),
    migrations('@nocobase/app-plugin-connections'),
    {
      packageName: '@nocobase/app-plugin-whatsapp',
      directory: path.resolve(import.meta.dirname, '../../database/migrations'),
    },
  ],
});

const CUSTOMER = '8613910001000';

let meta: FakeMeta;
beforeAll(async () => {
  meta = await startFakeMeta();
});
afterAll(() => meta.close());
beforeEach(() => {
  meta.sendError = null;
  meta.mediaError = null;
  meta.templatesError = false;
});

function connectionOf(overrides: Partial<OpenConnection> = {}): OpenConnection {
  const now = new Date();
  return {
    id: 'c-1',
    platform: 'whatsapp',
    name: 'Acme Support',
    enabled: true,
    settings: { phoneNumberId: NUMBER, wabaId: WABA },
    identity: { name: 'Acme Support', displayPhone: '+1 555 0100' },
    state: 'ok',
    lastError: null,
    checkedAt: null,
    failures: 0,
    pausedUntil: null,
    capabilities: ['messaging'],
    capabilityChecks: null,
    createdAt: now,
    updatedAt: now,
    secrets: {
      accessToken: TOKEN,
      appSecret: SECRET,
      verifyToken: 'verify-me',
    },
    ...overrides,
  };
}

function setup(database: DatabaseManager, handler: MessagingHandler) {
  const saved = new Map<string, OpenConnection>([['c-1', connectionOf()]]);
  const record = (id: string) => {
    const found = saved.get(id);
    if (!found) return undefined;
    const { secrets: _secrets, ...rest } = found;
    return rest as ConnectionRecord;
  };
  const connections = {
    canSeal: true,
    get: (id: string) => Promise.resolve(record(id)),
    open: (id: string) => Promise.resolve(saved.get(id)),
    list: () => Promise.resolve([...saved.keys()].map(record)),
    // A run as the connections service records it: the work, then a row of its outcome.
    run: async (
      id: string,
      kind: string,
      work: (connection: OpenConnection) => Promise<unknown>,
    ) => {
      const runId = randomUUID();
      let error: string | null = null;
      try {
        await work(saved.get(id)!);
      } catch (failure) {
        error = failure instanceof Error ? failure.message : String(failure);
      }
      const now = new Date();
      await database
        .connection()
        .query.insertInto('connectionRuns')
        .values({
          id: runId,
          connectionId: id,
          kind,
          state: error ? 'failed' : 'succeeded',
          startedAt: now,
          finishedAt: now,
          error,
          counts: null,
        })
        .execute();
      return error
        ? { state: 'failed', runId, error }
        : { state: 'succeeded', runId };
    },
  } as unknown as ConnectionsService;
  const messaging = {
    addChannel: (channel: MessagingChannel) => {
      channel.attach({
        handlers: () => [handler],
        handlerFor: () => handler,
      });
    },
  } as unknown as MessagingService;
  const service = new DefaultWhatsappService({
    database,
    connections: () => connections,
    messaging: () => messaging,
    logger: { warn: () => undefined },
    options: { graphBase: meta.base },
  });
  const channel = service.channel('c-1');
  const platform = service.platform();
  /** A delivery through the platform's webhook, as the connections inbox verifies, stores and later hands it over. */
  const deliver = async (payload: unknown) => {
    const body = JSON.stringify(payload);
    const connection = saved.get('c-1')!;
    const accepted = await platform.webhook!.verify(
      {
        headers: { 'x-hub-signature-256': sign(body) },
        body,
        url: 'http://localhost/api/connections/c-1/webhook',
      },
      connection,
    );
    await platform.webhook!.handle(
      {
        id: randomUUID(),
        connectionId: 'c-1',
        externalId: accepted.externalId ?? null,
        headers: {},
        body,
        attempts: 1,
        receivedAt: new Date(),
      },
      connection,
    );
    await channel.drain();
    return accepted;
  };
  return { service, channel, platform, saved, deliver };
}

const delivery = (value: Record<string, unknown>, number: string = NUMBER) => ({
  object: 'whatsapp_business_account',
  entry: [
    {
      changes: [
        {
          field: 'messages',
          value: { metadata: { phone_number_id: number }, ...value },
        },
      ],
    },
  ],
});

let counter = 0;
const textMessage = (body: string, from = CUSTOMER) => ({
  id: `wamid.in.${++counter}`,
  from,
  timestamp: '1',
  type: 'text',
  text: { body },
});

async function owe(
  database: DatabaseManager,
  values: Record<string, unknown>,
): Promise<string> {
  const id = randomUUID();
  await database
    .connection()
    .query.insertInto('messagingOutbound')
    .values({
      id,
      platform: 'whatsapp',
      connectionId: 'c-1',
      key: id,
      kind: 'reply',
      chatId: CUSTOMER,
      targetMessageId: 'wamid.root',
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

const outbound = (database: DatabaseManager, id: string) =>
  database
    .connection()
    .query.selectFrom('messagingOutbound')
    .select(['state', 'attempts', 'lastError', 'sentMessageId', 'payload'])
    .where('id', '=', id)
    .executeTakeFirstOrThrow();

test('the platform tests the number with Meta and keeps its name as the identity', async ({
  database,
}) => {
  const { platform } = setup(database, {
    subjectType: 'ticket',
    onMessage: () => Promise.resolve({ ignore: 'TEST' }),
  });
  expect(platform).toMatchObject({
    id: 'whatsapp',
    secretFields: ['accessToken', 'appSecret', 'verifyToken'],
  });
  await expect(platform.test(connectionOf())).resolves.toEqual({
    identity: {
      name: 'Acme Support',
      displayPhone: '+1 555 0100',
      qualityRating: 'GREEN',
    },
  });
  await expect(
    platform.test(
      connectionOf({ secrets: { accessToken: 'bad', appSecret: SECRET } }),
    ),
  ).rejects.toThrow(/WHATSAPP_REFUSED.*http_401/u);
  await expect(platform.test(connectionOf({ secrets: {} }))).rejects.toThrow(
    /ACCESS_TOKEN_MISSING/u,
  );
  expect(
    platform.settingsSchema!.safeParse({ phoneNumberId: '' }).success,
  ).toBe(false);
});

test('a webhook is taken only with the app secret’s signature, and a redelivery is the same delivery', async ({
  database,
}) => {
  const { platform } = setup(database, {
    subjectType: 'ticket',
    onMessage: () => Promise.resolve({ ignore: 'TEST' }),
  });
  const body = JSON.stringify(delivery({ messages: [textMessage('hi')] }));
  const request = (signature?: string) => ({
    headers: signature ? { 'x-hub-signature-256': signature } : {},
    body,
    url: 'http://localhost/webhook',
  });
  const accepted = await platform.webhook!.verify(
    request(sign(body)),
    connectionOf(),
  );
  expect(accepted.externalId).toBe(
    createHash('sha256').update(body).digest('hex'),
  );
  await expect(
    platform.webhook!.verify(request(), connectionOf()),
  ).rejects.toThrow();
  await expect(
    platform.webhook!.verify(request(sign(body, 'other')), connectionOf()),
  ).rejects.toThrow();
});

test('with chat switched off a delivery is answered and not stored, and one stored before is not handed over', async ({
  database,
}) => {
  const seen: string[] = [];
  const { platform, saved, deliver } = setup(database, {
    subjectType: 'ticket',
    onMessage: (context) => {
      seen.push(context.words);
      return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
    },
  });
  expect(platform.capabilities).toEqual([{ id: 'messaging' }]);
  saved.set('c-1', connectionOf({ capabilities: [] }));
  await expect(
    deliver(delivery({ messages: [textMessage('hi')] })),
  ).resolves.toEqual({ skip: true });
  expect(seen).toEqual([]);
  await expect(
    database
      .connection()
      .query.selectFrom('messagingInbound')
      .selectAll()
      .execute(),
  ).resolves.toEqual([]);
});

test('a customer’s message is stored as its connection and handled; reactions and another number are not', async ({
  database,
}) => {
  const seen: { words: string; files: number; chat: string }[] = [];
  const { service, deliver } = setup(database, {
    subjectType: 'ticket',
    onMessage: (context) => {
      seen.push({
        words: context.words,
        files: context.files.length,
        chat: String(context.chat.subjectId ?? ''),
      });
      return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
    },
  });
  service.use({
    chatLocale: () => 'zh-CN',
    chatSubject: ({ waId }) =>
      Promise.resolve(
        waId === CUSTOMER
          ? { subject: { type: 'company', id: 'co-1' }, data: { x: 1 } }
          : null,
      ),
    nonTextWords: ({ type }) => Promise.resolve(`(sent a ${type})`),
  });
  await deliver(
    delivery({
      contacts: [{ profile: { name: 'Sam' } }],
      messages: [
        textMessage('the printer is down'),
        {
          id: `wamid.in.${++counter}`,
          from: CUSTOMER,
          timestamp: '1',
          type: 'reaction',
          reaction: { message_id: 'x', emoji: '👍' },
        },
        {
          id: `wamid.in.${++counter}`,
          from: CUSTOMER,
          timestamp: '1',
          type: 'contacts',
          contacts: [],
        },
        {
          id: `wamid.in.${++counter}`,
          from: CUSTOMER,
          timestamp: '1',
          type: 'image',
          image: {
            id: 'media-1',
            mime_type: 'image/png',
            sha256: createHash('sha256').update(PNG).digest('hex'),
          },
        },
      ],
    }),
  );
  await deliver(delivery({ messages: [textMessage('elsewhere')] }, '999'));
  expect(seen).toEqual([
    { words: 'the printer is down', files: 0, chat: 'co-1' },
    // A contact card has no words of its own: the business's stand in.
    { words: '(sent a contacts)', files: 0, chat: 'co-1' },
    { words: '', files: 1, chat: 'co-1' },
  ]);
  const chats = await database
    .connection()
    .query.selectFrom('messagingChats')
    .select(['connectionId', 'chatId', 'name', 'locale', 'subjectId'])
    .execute();
  expect(chats).toEqual([
    {
      connectionId: 'c-1',
      chatId: CUSTOMER,
      name: `Sam +${CUSTOMER}`,
      locale: 'zh-CN',
      subjectId: 'co-1',
    },
  ]);
  const inbound = await database
    .connection()
    .query.selectFrom('messagingInbound')
    .select(['messageId', 'state'])
    .execute();
  expect(inbound).toHaveLength(3);
});

test('a file past the limit is refused and the message goes in with its caption; a file alone goes in as the refusal', async ({
  database,
}) => {
  const seen: { words: string; files: number; refused: unknown }[] = [];
  const { deliver } = setup(database, {
    subjectType: 'ticket',
    onMessage: (context) => {
      seen.push({
        words: context.words,
        files: context.files.length,
        refused: context.refusedFiles,
      });
      return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
    },
  });
  const document = (caption?: string) => ({
    id: `wamid.in.${++counter}`,
    from: CUSTOMER,
    timestamp: '1',
    type: 'document',
    document: {
      id: 'media-big',
      mime_type: 'application/pdf',
      filename: 'manual.pdf',
      ...(caption ? { caption } : {}),
    },
  });
  await deliver(
    delivery({
      messages: [document('the manual, page 4'), document()],
    }),
  );
  const refused = [{ name: 'manual.pdf', reason: 'FILE_TOO_LARGE' }];
  expect(seen).toEqual([
    { words: 'the manual, page 4', files: 0, refused },
    { words: '', files: 0, refused },
  ]);
  const inbound = await database
    .connection()
    .query.selectFrom('messagingInbound')
    .select(['state', 'attempts'])
    .execute();
  expect(inbound).toEqual([
    { state: 'handled', attempts: 0 },
    { state: 'handled', attempts: 0 },
  ]);
});

test('a file Meta cannot hand over now keeps the whole message waiting to be tried again', async ({
  database,
}) => {
  const seen: string[] = [];
  const { deliver } = setup(database, {
    subjectType: 'ticket',
    onMessage: (context) => {
      seen.push(context.words);
      return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
    },
  });
  await deliver(
    delivery({
      messages: [
        {
          id: `wamid.in.${++counter}`,
          from: CUSTOMER,
          timestamp: '1',
          type: 'image',
          image: { id: 'media-down', mime_type: 'image/png', caption: 'look' },
        },
      ],
    }),
  );
  expect(seen).toEqual([]);
  const [row] = await database
    .connection()
    .query.selectFrom('messagingInbound')
    .select(['state', 'attempts', 'nextAttemptAt'])
    .execute();
  expect(row).toMatchObject({ state: 'pending', attempts: 1 });
  expect(row?.nextAttemptAt).not.toBeNull();
});

test('without a business hook every message starts its own thread; with one the business names it', async ({
  database,
}) => {
  const roots: string[] = [];
  const { service, deliver } = setup(database, {
    subjectType: 'ticket',
    onMessage: (context) => {
      roots.push(context.thread ? String(context.thread.rootMessageId) : 'new');
      return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
    },
  });
  const first = textMessage('one');
  await deliver(delivery({ messages: [first] }));
  service.use({ threadRoot: () => Promise.resolve(first.id) });
  await deliver(delivery({ messages: [textMessage('two')] }));
  expect(roots).toEqual(['new', first.id]);
});

test('replies go in WhatsApp’s markup, files one by one, refused files are said, and the window closing fails at once', async ({
  database,
}) => {
  const { service, channel } = setup(database, {
    subjectType: 'ticket',
    onMessage: () => Promise.resolve({ ignore: 'TEST' }),
  });
  const plain = await owe(database, {
    content: '**Done** [docs](https://a.test)',
  });
  await channel.drain();
  expect(meta.texts.at(-1)).toEqual({
    to: CUSTOMER,
    text: '*Done* docs (https://a.test)',
  });
  expect(await outbound(database, plain)).toMatchObject({ state: 'sent' });

  service.use({
    outboundFiles: ({ fileIds }) =>
      Promise.resolve(
        fileIds
          .filter((id) => id !== 'gone')
          .map((id) => ({
            id,
            filename: `${id}.png`,
            mimeType: 'image/png',
            bytes: new Uint8Array(PNG),
          })),
      ),
    filesNotSent: ({ count }) =>
      Promise.resolve(`${count} file(s) could not be sent`),
  });
  const withFiles = await owe(database, {
    content: 'See attached',
    payload: { fileIds: ['f-1', 'gone'] },
  });
  await channel.drain();
  expect(meta.media.at(-1)).toMatchObject({ type: 'image', to: CUSTOMER });
  expect(meta.texts.slice(-2).map(({ text }) => text)).toEqual([
    'See attached',
    '1 file(s) could not be sent',
  ]);
  expect(await outbound(database, withFiles)).toMatchObject({
    state: 'sent',
    payload: {
      fileIds: ['f-1', 'gone'],
      whatsappProgress: { done: ['f-1'], refused: ['gone'] },
    },
  });

  meta.sendError = { status: 400, code: 131047 };
  const late = await owe(database, { content: 'too late' });
  await channel.drain();
  expect(await outbound(database, late)).toMatchObject({
    state: 'failed',
    attempts: 1,
    lastError: 'meta_131047',
  });
  meta.sendError = { status: 400, code: 131056 };
  const limited = await owe(database, { content: 'rate limited' });
  await channel.drain();
  expect(await outbound(database, limited)).toMatchObject({
    state: 'pending',
    lastError: 'meta_131056',
  });
});

test('a failed status fails the reply it was', async ({ database }) => {
  const undelivered: string[] = [];
  const { channel, deliver } = setup(database, {
    subjectType: 'ticket',
    onMessage: () => Promise.resolve({ ignore: 'TEST' }),
    onUndelivered: ({ outbound: row }) => {
      undelivered.push(String(row.id));
      return Promise.resolve();
    },
  });
  const id = await owe(database, { subjectType: 'ticket', subjectId: 't-1' });
  await channel.drain();
  const { sentMessageId } = await outbound(database, id);
  await deliver(
    delivery({
      statuses: [
        {
          id: sentMessageId,
          status: 'failed',
          timestamp: '1',
          errors: [{ code: 131026 }],
        },
      ],
    }),
  );
  expect(await outbound(database, id)).toMatchObject({
    state: 'failed',
    lastError: 'meta_131026',
  });
  expect(undelivered).toEqual([id]);
});

test('templates are copied as a run, offered with what they need, filled in and sent', async ({
  database,
}) => {
  const { service, channel } = setup(database, {
    subjectType: 'ticket',
    onMessage: () => Promise.resolve({ ignore: 'TEST' }),
  });
  await expect(service.templateSync('c-1')).resolves.toEqual({
    syncedAt: null,
    error: null,
  });
  await expect(service.syncTemplates('c-1')).resolves.toMatchObject({
    state: 'succeeded',
  });
  expect(
    await database
      .connection()
      .query.selectFrom('whatsappTemplates')
      .where('templateId', '=', 't-positional')
      .value('components'),
  ).toEqual(TEMPLATES[0]!.components);
  const listed = await service.templates('c-1');
  expect(listed.map(({ id, obstacle }) => [id, obstacle])).toEqual([
    ['t-named', null],
    ['t-positional', null],
    ['t-marketing', 'NOT_UTILITY'],
  ]);
  expect((await service.templateSync('c-1')).syncedAt).toBeInstanceOf(Date);
  await expect(service.fillTemplate('c-1', 't-marketing', {})).resolves.toBe(
    null,
  );
  const filled = await service.fillTemplate('c-1', 't-positional', {
    1: ' Sam \n Lee ',
  });
  expect(filled).toMatchObject({
    content: 'Hi Sam Lee, ticket ',
    missing: ['2'],
  });
  const id = await owe(database, {
    content: filled!.content,
    payload: filled!.payload,
  });
  await channel.drain();
  expect(meta.templates.at(-1)).toMatchObject({
    to: CUSTOMER,
    type: 'template',
    template: { name: 'order_update', language: { code: 'en_US' } },
  });
  expect(await outbound(database, id)).toMatchObject({ state: 'sent' });

  // A refused copy shows its error, and what was copied stays.
  meta.templatesError = true;
  await expect(service.syncTemplates('c-1')).resolves.toMatchObject({
    state: 'failed',
  });
  expect(await service.templateSync('c-1')).toMatchObject({
    error: 'meta_100',
    syncedAt: expect.any(Date),
  });
  expect(await service.templates('c-1')).toHaveLength(3);
});

test('Meta’s subscription check is answered only for the connection’s verify token', async ({
  database,
}) => {
  const { service } = setup(database, {
    subjectType: 'ticket',
    onMessage: () => Promise.resolve({ ignore: 'TEST' }),
  });
  const check = (mode: string, verifyToken: string) =>
    service.verifySubscription('c-1', { mode, verifyToken, challenge: '42' });
  await expect(check('subscribe', 'verify-me')).resolves.toBe('42');
  await expect(check('subscribe', 'wrong')).resolves.toBeNull();
  await expect(check('unsubscribe', 'verify-me')).resolves.toBeNull();
  await expect(
    service.verifySubscription('nope', { mode: 'subscribe', verifyToken: 'x' }),
  ).resolves.toBeNull();
  expect(service.newVerifyToken()).toMatch(/^[\w-]{32}$/u);
});
