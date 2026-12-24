import { fileURLToPath } from 'node:url';

import { createDatabaseTest } from '@nocobase/app-testing/server';
import type { DatabaseManager } from '@nocobase/db';
import { expect } from 'vitest';

import {
  MessagingChannel,
  MessagingIgnored,
  type MessagingChatDetails,
  type MessagingHandler,
  type MessagingRow,
  type MessagingSendTarget,
} from '../../server/index.js';
import { DefaultMessagingService } from '../../server/services/messaging.js';

// The engine against a real database, with a platform played in memory: what it stores, how it hands messages to the
// business, what it records of their outcome, and how it sends what is owed.

const test = createDatabaseTest({
  migrations: [
    {
      packageName: '@nocobase/app-plugin-messaging',
      directory: fileURLToPath(
        new URL('../../database/migrations', import.meta.url),
      ),
    },
  ],
});

const logger = { warn: () => undefined };

class PermanentError extends Error {}

class FakeChannel extends MessagingChannel {
  readonly platform = 'fake';
  readonly connectionId = 'default';
  enabled = true;
  sent: MessagingSendTarget[] = [];
  failSend: Error | null = null;

  app(): Promise<MessagingRow | undefined> {
    return Promise.resolve({ id: 'default', enabled: this.enabled });
  }

  protected send(_app: MessagingRow, target: MessagingSendTarget) {
    if (this.failSend) return Promise.reject(this.failSend);
    this.sent.push(target);
    return Promise.resolve(`sent-${this.sent.length}`);
  }

  protected chatDetails(): Promise<MessagingChatDetails> {
    return Promise.resolve({
      name: 'Customer chat',
      external: true,
      data: { hint: 1 },
    });
  }

  protected senderName(_app: MessagingRow, _chat: string, senderId: string) {
    return Promise.resolve(`Name of ${senderId}`);
  }

  protected read(_app: MessagingRow, inbound: MessagingRow) {
    return Promise.resolve(String(inbound.content));
  }

  protected errorCode(error: unknown): string {
    return error instanceof PermanentError ? 'GONE' : 'SEND_FAILED';
  }

  protected defaultLocale(): string {
    return 'en-US';
  }

  protected override isPermanent(error: unknown): boolean {
    return error instanceof PermanentError;
  }

  receiveText(messageId: string, content: string, root = messageId) {
    return this.store({
      messageId,
      chatId: 'chat-1',
      rootMessageId: root,
      senderId: 'user-1',
      fromOwnTenant: false,
      mentionsBot: true,
      messageType: 'text',
      content,
    });
  }
}

function setup(
  database: DatabaseManager,
  handler: MessagingHandler,
  messagingOff?: (connectionId: string) => Promise<boolean>,
) {
  const service = new DefaultMessagingService(database, logger, messagingOff);
  const channel = new FakeChannel(database, logger);
  service.addChannel(channel);
  service.handle(handler);
  return { service, channel };
}

const inbound = (database: DatabaseManager) =>
  database
    .connection()
    .query.selectFrom('messagingInbound')
    .selectAll()
    .orderBy('createdAt', 'asc')
    .execute();

test('stores a message once and binds its thread to what the handler answers', async ({
  database,
}) => {
  const seen: string[] = [];
  const registered: unknown[] = [];
  const { channel } = setup(database, {
    subjectType: 'ticket',
    chatRegistered: ({ details }) => {
      registered.push(details.data);
      return Promise.resolve();
    },
    onMessage: ({ words, thread, sender }) => {
      seen.push(`${words}|${thread ? 'thread' : 'new'}|${sender.name}`);
      return Promise.resolve({
        subject: { type: 'ticket', id: 't-1' },
        resultId: thread ? 'entry-1' : null,
      });
    },
  });
  await channel.receiveText('m-1', 'Help');
  await channel.receiveText('m-1', 'Help');
  await channel.drain();
  await channel.receiveText('m-2', 'More', 'm-1');
  await channel.drain();

  expect(seen).toEqual([
    'Help|new|Name of user-1',
    'More|thread|Name of user-1',
  ]);
  expect(registered).toEqual([{ hint: 1 }]);
  const rows = await inbound(database);
  expect(rows).toHaveLength(2);
  expect(rows[1]).toMatchObject({
    state: 'handled',
    subjectType: 'ticket',
    subjectId: 't-1',
    resultId: 'entry-1',
    senderName: 'Name of user-1',
    refusedFiles: null,
  });
  const query = database.connection().query;
  await expect(
    query.selectFrom('messagingThreads').selectAll().execute(),
  ).resolves.toEqual([
    expect.objectContaining({ rootMessageId: 'm-1', subjectId: 't-1' }),
  ]);
  await expect(
    query.selectFrom('messagingSenders').selectAll().execute(),
  ).resolves.toEqual([
    expect.objectContaining({ senderId: 'user-1', name: 'Name of user-1' }),
  ]);
  await expect(channel.isBoundThread('m-1')).resolves.toBe(true);
});

test('keeps a message waiting until its chat is requeued', async ({
  database,
}) => {
  let bound = false;
  const { channel, service } = setup(database, {
    subjectType: 'ticket',
    admit: () =>
      Promise.resolve(bound ? undefined : { wait: 'GROUP_NOT_BOUND' }),
    onMessage: () =>
      Promise.resolve({ subject: { type: 'ticket', id: 't-1' } }),
  });
  await channel.receiveText('m-1', 'Help');
  await channel.drain();
  expect((await inbound(database))[0]).toMatchObject({
    state: 'waiting',
    reason: 'GROUP_NOT_BOUND',
  });
  bound = true;
  await expect(
    service.requeue({
      platform: 'fake',
      connectionId: 'default',
      chatId: 'chat-1',
    }),
  ).resolves.toBe(1);
  await channel.drain();
  expect((await inbound(database))[0]).toMatchObject({ state: 'handled' });
});

test('ignores an empty message, an ignored one, and rolls back a refused one', async ({
  database,
}) => {
  const { channel } = setup(database, {
    subjectType: 'ticket',
    onMessage: async ({ words, connection }) => {
      if (words === 'skip') return { ignore: 'NOT_FOR_US' };
      await connection.query
        .updateTable('messagingChats')
        .set({ name: 'changed' })
        .where('chatId', '=', 'chat-1')
        .execute();
      throw new MessagingIgnored('TICKET_FINISHED');
    },
  });
  await channel.receiveText('m-1', '');
  await channel.receiveText('m-2', 'skip');
  await channel.receiveText('m-3', 'refused');
  await channel.drain();
  const rows = await inbound(database);
  expect(rows.map((row) => [row.state, row.reason])).toEqual([
    ['ignored', 'EMPTY'],
    ['ignored', 'NOT_FOR_US'],
    ['ignored', 'TICKET_FINISHED'],
  ]);
  const chat = await database
    .connection()
    .query.selectFrom('messagingChats')
    .selectAll()
    .executeTakeFirstOrThrow();
  expect(chat.name).toBe('Customer chat');
});

test('retries a failing message with backoff', async ({ database }) => {
  const { channel } = setup(database, {
    subjectType: 'ticket',
    onMessage: () => Promise.reject(new Error('boom')),
  });
  await channel.receiveText('m-1', 'Help');
  await channel.drain();
  const [row] = await inbound(database);
  expect(row).toMatchObject({
    state: 'pending',
    attempts: 1,
    reason: 'HANDLING_FAILED',
  });
  expect(new Date(String(row.nextAttemptAt)).getTime()).toBeGreaterThan(
    Date.now() + 30_000,
  );
});

test('sends once per key, prepares the text, and reports what cannot be delivered', async ({
  database,
}) => {
  const undelivered: string[] = [];
  const { channel, service } = setup(database, {
    subjectType: 'ticket',
    onMessage: () =>
      Promise.resolve({ subject: { type: 'ticket', id: 't-1' } }),
    prepare: ({ outbound }) =>
      Promise.resolve(
        outbound.kind === 'ack'
          ? { text: 'Prepared', payload: { chosen: true } }
          : undefined,
      ),
    onUndelivered: ({ outbound }) => {
      undelivered.push(String(outbound.kind));
      return Promise.resolve();
    },
  });
  const queue = (key: string, kind: string, payload?: unknown) =>
    database.connection().transaction((connection) =>
      service.send(connection, {
        key,
        payload,
        platform: 'fake',
        connectionId: 'default',
        chatId: 'chat-1',
        targetMessageId: 'm-1',
        kind,
        text: 'Recorded',
        subject: { type: 'ticket', id: 't-1' },
      }),
    );
  const storedPayload = (id: string) =>
    database
      .connection()
      .query.selectFrom('messagingOutbound')
      .where('id', '=', id)
      .value('payload');
  const first = await queue('ack:t-1', 'ack', { fileIds: ['a'] });
  expect(await storedPayload(first)).toEqual({ fileIds: ['a'] });
  await expect(queue('ack:t-1', 'ack')).resolves.toBe(first);
  await channel.drain();
  expect(await storedPayload(first)).toEqual({ chosen: true });
  expect(channel.sent).toEqual([
    expect.objectContaining({
      text: 'Prepared',
      payload: { chosen: true },
      uuid: first,
      subject: { type: 'ticket', id: 't-1' },
    }),
  ]);

  channel.failSend = new PermanentError('gone');
  const reply = await queue('reply:1', 'reply');
  await channel.drain();
  const row = await database
    .connection()
    .query.selectFrom('messagingOutbound')
    .selectAll()
    .where('id', '=', reply)
    .executeTakeFirstOrThrow();
  expect(row).toMatchObject({
    state: 'failed',
    lastError: 'GONE',
    payload: null,
  });
  expect(undelivered).toEqual(['reply']);

  channel.failSend = null;
  // Retry a row saved before the adapter was given structured payloads.
  await database
    .connection()
    .query.updateTable('messagingOutbound')
    .set({ payload: '{"fileIds":["old"]}' })
    .where('id', '=', reply)
    .execute();
  await expect(
    service.retry(reply, { type: 'ticket', id: 'other' }),
  ).resolves.toBe(false);
  await expect(
    service.retry(reply, { type: 'ticket', id: 't-1' }),
  ).resolves.toBe(true);
  await channel.drain();
  expect(channel.sent).toHaveLength(2);
  expect(channel.sent[1]?.payload).toEqual({ fileIds: ['old'] });
});

test('preparing a reply can clear a previously stored payload', async ({
  database,
  connection,
}) => {
  const { service, channel } = setup(database, {
    subjectType: 'ticket',
    onMessage: async () => ({ ignore: 'TEST' }),
    prepare: async () => ({ text: 'Text only', payload: null }),
  });
  const id = await service.send(connection, {
    platform: 'fake',
    connectionId: 'default',
    chatId: 'chat-1',
    targetMessageId: 'm-1',
    kind: 'reply',
    text: 'With files',
    subject: { type: 'ticket', id: 't-1' },
    payload: { fileIds: ['a'] },
  });
  await channel.drain();
  expect(
    await connection.query
      .selectFrom('messagingOutbound')
      .select(['content', 'payload'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow(),
  ).toEqual({ content: 'Text only', payload: null });
});

test('drops what arrives and fails what is owed while messaging is switched off', async ({
  database,
}) => {
  let off = false;
  const seen: string[] = [];
  const undelivered: string[] = [];
  const { channel, service } = setup(
    database,
    {
      subjectType: 'ticket',
      onMessage: ({ words }) => {
        seen.push(words);
        return Promise.resolve({ subject: { type: 'ticket', id: 't-1' } });
      },
      onUndelivered: ({ outbound }) => {
        undelivered.push(String(outbound.kind));
        return Promise.resolve();
      },
    },
    (connectionId) => Promise.resolve(connectionId === 'default' && off),
  );
  off = true;
  await expect(channel.messagingOff()).resolves.toBe(true);
  await channel.receiveText('m-2', 'While off');
  const id = await database.connection().transaction((connection) =>
    service.send(connection, {
      platform: 'fake',
      connectionId: 'default',
      chatId: 'chat-1',
      targetMessageId: 'm-1',
      kind: 'reply',
      text: 'Hello',
      subject: { type: 'ticket', id: 't-1' },
    }),
  );
  await channel.drain();

  expect(seen).toEqual([]);
  expect(channel.sent).toEqual([]);
  const rows = await inbound(database);
  expect(rows).toEqual([]);
  const row = await database
    .connection()
    .query.selectFrom('messagingOutbound')
    .selectAll()
    .where('id', '=', id)
    .executeTakeFirstOrThrow();
  expect(row).toMatchObject({
    state: 'failed',
    attempts: 1,
    lastError: 'MESSAGING_OFF',
  });
  expect(undelivered).toEqual(['reply']);

  off = false;
  await channel.receiveText('m-3', 'After');
  await channel.drain();
  expect(seen).toEqual(['After']);
});

test('records what is owed to an offline chat as sent without sending it', async ({
  database,
}) => {
  const { channel, service } = setup(database, {
    subjectType: 'ticket',
    offline: () => Promise.resolve(true),
    onMessage: () =>
      Promise.resolve({ subject: { type: 'ticket', id: 't-1' } }),
  });
  const id = await database.connection().transaction((connection) =>
    service.send(connection, {
      platform: 'fake',
      connectionId: 'default',
      chatId: 'chat-1',
      targetMessageId: 'm-1',
      kind: 'notice',
      text: 'Hello',
    }),
  );
  await channel.drain();
  expect(channel.sent).toEqual([]);
  const row = await database
    .connection()
    .query.selectFrom('messagingOutbound')
    .selectAll()
    .executeTakeFirstOrThrow();
  expect(row).toMatchObject({ state: 'sent', sentMessageId: `offline:${id}` });
});

test('removes a chat with what is pending in it, and prunes what is old', async ({
  database,
}) => {
  const removed: string[] = [];
  const { channel } = setup(database, {
    subjectType: 'ticket',
    chatRemoved: ({ chat }) => {
      removed.push(String(chat.chatId));
      return Promise.resolve();
    },
    onMessage: () =>
      Promise.resolve({ subject: { type: 'ticket', id: 't-1' } }),
  });
  await channel.receiveText('m-1', 'Help');
  await channel.drain();
  await channel.prune(new Date(Date.now() + 31 * 86_400_000));
  await expect(inbound(database)).resolves.toEqual([]);
  await expect(channel.removeChat('chat-1')).resolves.toBe(true);
  expect(removed).toEqual(['chat-1']);
  await expect(channel.isBoundThread('m-1')).resolves.toBe(false);
});

test('an expired claim is taken over by one process, however many read it', async ({
  database,
}) => {
  const handler: MessagingHandler = {
    subjectType: 'ticket',
    onMessage: () =>
      Promise.resolve({
        subject: { type: 'ticket', id: 't-1' },
        resultId: null,
      }),
  };
  const { channel: first } = setup(database, handler);
  const { channel: second } = setup(database, handler);
  await first.receiveText('m-1', 'Help');
  // Receiving starts its own handling: that is over before the row is put back as a stopped process leaves it.
  await first.drain();
  await database
    .connection()
    .query.updateTable('messagingInbound')
    .set({ state: 'processing', claimedUntil: new Date(Date.now() - 1000) })
    .where('messageId', '=', 'm-1')
    .execute();
  // Both have read the expired claim before either takes it over.
  const [expired] = await inbound(database);
  const now = new Date();
  const claims = [
    await first['claim']('messagingInbound', expired, now),
    await second['claim']('messagingInbound', expired, now),
  ];
  expect(claims).toEqual([true, false]);
});
