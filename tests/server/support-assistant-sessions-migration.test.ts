import { createDatabaseManager } from '@nocobase/db';
import sqlite from '@nocobase/db-sqlite';
import { afterEach, expect, test } from 'vitest';

import createSessions from '../../database/main/migrations/202611070050_create_support_assistant_sessions.js';
import endSessions from '../../database/main/migrations/202611260200_end_support_assistant_sessions.js';

// A person's conversations with the assistant on a ticket: any number once the migration has run, each with its title
// and when it was used last, and one each again after it is reversed, the one used last kept.

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

async function fixture() {
  const database = createDatabaseManager({
    connections: { main: sqlite({ filename: ':memory:' }) },
  });
  cleanups.push(() => database.destroy());
  const connection = await database.connect();
  await createSessions.up({ builder: connection.builder } as never);
  return connection;
}

const row = (
  id: string,
  sessionId: string,
  more: { title?: string; lastUsedAt?: Date } = {},
) => ({
  id,
  ticketId: 't-1',
  userId: 'u-1',
  sessionId,
  createdAt: new Date('2026-11-01T00:00:00Z'),
  ...more,
});

test('lets a person keep several conversations on a ticket, and reverses to the one used last', async () => {
  const connection = await fixture();
  const context = {
    builder: connection.builder,
    query: connection.query,
  } as never;
  const query = connection.query as any;
  await query
    .insertInto('supportAssistantSessions')
    .values(row('a', 's-1'))
    .execute();
  // Before it, a second conversation for the same person and ticket is refused.
  await expect(
    query
      .insertInto('supportAssistantSessions')
      .values(row('b', 's-2'))
      .execute(),
  ).rejects.toThrow();

  await endSessions.up(context);
  await query
    .insertInto('supportAssistantSessions')
    .values(
      row('b', 's-2', {
        title: 'Second',
        lastUsedAt: new Date('2026-11-03T00:00:00Z'),
      }),
    )
    .execute();
  await query
    .updateTable('supportAssistantSessions')
    .set({ title: 'First', lastUsedAt: new Date('2026-11-05T00:00:00Z') })
    .where('id', '=', 'a')
    .execute();
  const all = await query
    .selectFrom('supportAssistantSessions')
    .select(['sessionId', 'title'])
    .where('ticketId', '=', 't-1')
    .where('userId', '=', 'u-1')
    .orderBy('sessionId')
    .execute();
  expect(all).toEqual([
    { sessionId: 's-1', title: 'First' },
    { sessionId: 's-2', title: 'Second' },
  ]);

  await endSessions.down(context);
  const left = await query
    .selectFrom('supportAssistantSessions')
    .selectAll()
    .execute();
  // The one used last stays.
  expect(left.map((item: { sessionId: string }) => item.sessionId)).toEqual([
    's-1',
  ]);
  expect(left[0]).not.toHaveProperty('title');
  expect(left[0]).not.toHaveProperty('lastUsedAt');
  await expect(
    query
      .insertInto('supportAssistantSessions')
      .values(row('c', 's-3'))
      .execute(),
  ).rejects.toThrow();
});
