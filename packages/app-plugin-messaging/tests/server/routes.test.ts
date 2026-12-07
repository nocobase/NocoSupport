import { fileURLToPath } from 'node:url';

import {
  ApiError,
  apiErrorHandler,
  findApiDocumentSchemaProblems,
  findUndeclaredApiRoutes,
  generateApiDocument,
} from '@nocobase/app-server/router';
import { createDatabaseTest } from '@nocobase/app-testing/server';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { describe, expect } from 'vitest';

import routes from '../../server/routes/index.js';
import { createChatsRoutes } from '../../server/routes/chats.js';
import { DefaultMessagingService } from '../../server/services/messaging.js';

// The Chats card's routes against a real database: a connection's chats with what waits or failed in each, and trying a
// chat again.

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

// Stand-ins for the authentication and authorization plugins: `x-test-user` signs in, and `x-test-grants` lists the
// `connections` settings actions the caller holds.
const authenticate: MiddlewareHandler = async (context, next) => {
  if (!context.req.header('x-test-user'))
    throw new ApiError({
      status: 'UNAUTHENTICATED',
      reason: 'UNAUTHENTICATED',
      domain: 'app',
      message: 'Sign in.',
    });
  await next();
};
const authorization: MiddlewareHandler = async (context, next) => {
  const grants = (context.req.header('x-test-grants') ?? '').split(',');
  context.set('authz', {
    require: ({
      resource,
      action,
    }: {
      resource: { id: string };
      action: string;
    }) => {
      if (resource.id !== 'connections' || !grants.includes(action))
        throw new ApiError({
          status: 'PERMISSION_DENIED',
          reason: 'AUTHORIZATION_DENIED',
          domain: 'authorization',
          message: 'Denied.',
        });
      return Promise.resolve();
    },
  } as never);
  await next();
};

const service = (database: DatabaseManager) =>
  new DefaultMessagingService(database, { warn: () => undefined });

function mount(database: DatabaseManager): Hono {
  const app = new Hono();
  app.onError(apiErrorHandler);
  const messaging = service(database);
  app.route(
    '/api',
    createChatsRoutes({
      authenticate,
      authorization,
      service: () => messaging,
    }),
  );
  return app;
}

const as = (grants: string): RequestInit => ({
  headers: { 'x-test-user': '1', 'x-test-grants': grants },
});

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 1, 0, minutes));

/** Two chats of connection c1, one of c2; in the first, a message waits, one failed and a reply failed. */
async function seed(database: DatabaseManager): Promise<void> {
  const db = database.connection().query;
  const chat = (
    id: string,
    connectionId: string,
    chatId: string,
    minutes: number,
  ) => ({
    id,
    platform: 'discord',
    connectionId,
    chatId,
    name: `Chat ${chatId}`,
    external: false,
    subjectType: id === 'row-1' ? 'company' : null,
    subjectId: id === 'row-1' ? 'co-1' : null,
    locale: 'en-US',
    createdAt: at(minutes),
    updatedAt: at(minutes),
  });
  await db
    .insertInto('messagingChats')
    .values([
      chat('row-1', 'c1', 'chan-1', 1),
      chat('row-2', 'c1', 'chan-2', 2),
      chat('row-3', 'c2', 'chan-3', 3),
    ])
    .execute();
  const inbound = (id: string, state: string, minutes: number) => ({
    id,
    platform: 'discord',
    connectionId: 'c1',
    messageId: `m-${id}`,
    chatId: 'chan-1',
    rootMessageId: `m-${id}`,
    senderId: 'u1',
    senderName: null,
    fromOwnTenant: false,
    mentionsBot: true,
    messageType: 'text',
    content: 'hello',
    mentions: null,
    state,
    reason: state === 'waiting' ? 'NOT_BOUND' : null,
    attempts: state === 'failed' ? 5 : 0,
    nextAttemptAt: null,
    claimedUntil: null,
    subjectType: null,
    subjectId: null,
    resultId: null,
    refusedFiles: null,
    createdAt: at(minutes),
  });
  await db
    .insertInto('messagingInbound')
    .values([
      inbound('i1', 'waiting', 10),
      inbound('i2', 'failed', 20),
      inbound('i3', 'handled', 30),
    ])
    .execute();
  await db
    .insertInto('messagingThreads')
    .values({
      id: 't1',
      platform: 'discord',
      connectionId: 'c1',
      chatId: 'chan-1',
      rootMessageId: 'm-i3',
      subjectType: 'ticket',
      subjectId: 'tk-1',
      createdAt: at(30),
    })
    .execute();
  await db
    .insertInto('messagingOutbound')
    .values({
      id: 'o1',
      platform: 'discord',
      connectionId: 'c1',
      key: 'reply-1',
      subjectType: 'ticket',
      subjectId: 'tk-1',
      resultId: null,
      kind: 'reply',
      chatId: 'chan-1',
      targetMessageId: 'm-i3',
      content: 'Hi',
      payload: null,
      state: 'failed',
      attempts: 5,
      nextAttemptAt: null,
      claimedUntil: null,
      lastError: 'GONE',
      sentMessageId: null,
      createdAt: at(31),
      sentAt: null,
    })
    .execute();
}

describe('messaging chats routes', () => {
  test('answer anonymous callers 401 and callers without the grant 403', async ({
    database,
  }) => {
    await seed(database);
    const app = mount(database);
    const list = '/api/messaging/chats?connectionId=c1';
    expect((await app.request(list)).status).toBe(401);
    expect((await app.request(list, as(''))).status).toBe(403);
    // Reading does not let anyone try a chat again.
    const retry = await app.request('/api/messaging/chats/row-1/retry', {
      method: 'POST',
      ...as('read'),
    });
    expect(retry.status).toBe(403);
  });

  test("list a connection's chats with what waits or failed in each, the newest first", async ({
    database,
  }) => {
    await seed(database);
    const app = mount(database);
    const response = await app.request(
      '/api/messaging/chats?connectionId=c1',
      as('read'),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: Record<string, unknown>[];
      meta: { total: number };
    };
    expect(body.meta.total).toBe(2);
    expect(body.data.map((chat) => chat.chatId)).toEqual(['chan-2', 'chan-1']);
    expect(body.data[1]).toMatchObject({
      id: 'row-1',
      name: 'Chat chan-1',
      subject: { type: 'company', id: 'co-1' },
      messages: 3,
      threads: 1,
      waiting: 1,
      failed: 1,
      failedReplies: 1,
      lastMessageAt: at(30).toISOString(),
    });
    expect(body.data[0]).toMatchObject({
      subject: null,
      messages: 0,
      threads: 0,
      waiting: 0,
      failed: 0,
      failedReplies: 0,
      lastMessageAt: null,
    });
  });

  test('try a chat again: what waited or failed goes back to handling, and its failed replies are sent again', async ({
    database,
  }) => {
    await seed(database);
    const app = mount(database);
    const retry = await app.request('/api/messaging/chats/row-1/retry', {
      method: 'POST',
      ...as('manage'),
    });
    expect(retry.status).toBe(200);
    await expect(retry.json()).resolves.toEqual({ data: { retried: 3 } });
    const db = database.connection().query;
    const states = await db
      .selectFrom('messagingInbound')
      .select(['id', 'state'])
      .orderBy('id')
      .execute();
    expect(states).toEqual([
      { id: 'i1', state: 'pending' },
      { id: 'i2', state: 'pending' },
      { id: 'i3', state: 'handled' },
    ]);
    const reply = await db
      .selectFrom('messagingOutbound')
      .select(['state', 'attempts', 'lastError'])
      .executeTakeFirstOrThrow();
    expect(reply).toEqual({ state: 'pending', attempts: 0, lastError: null });
    const gone = await app.request('/api/messaging/chats/nope/retry', {
      method: 'POST',
      ...as('manage'),
    });
    expect(gone.status).toBe(404);
  });

  test('declare every route for the API document', async ({ database }) => {
    const router = createChatsRoutes({
      authenticate,
      authorization,
      service: () => service(database),
    });
    expect(findUndeclaredApiRoutes(router)).toEqual([]);
    const document = await generateApiDocument(router, {
      info: { title: 'test', version: '0' },
    });
    expect(findApiDocumentSchemaProblems(document)).toEqual([]);
    expect(routes).toHaveLength(1);
  });
});
