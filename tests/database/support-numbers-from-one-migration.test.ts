import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { DatabaseConnection, MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-numbers-from-one-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

async function counter(
  connection: DatabaseConnection,
  key: string,
): Promise<number | undefined> {
  const row = await connection.query
    .selectFrom('supportCounters')
    .select('value')
    .where('key', '=', key)
    .executeTakeFirst();
  return row ? Number(row.value) : undefined;
}

describeMigration('202611080030_start_numbers_at_one', {
  sources,
  // No ticket yet with its counter at the old start; a task already numbered, its counter past it.
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportCounters')
      .values({ key: 'ticketNumber', value: 1000 })
      .execute();
    const now = new Date();
    await connection.query
      .insertInto('tasks')
      .values({
        id: 'task-1',
        number: 1001,
        title: 'task-1',
        ownerId: 'u1',
        status: 'todo',
        statusChangedAt: now,
        lifecycleVersion: 1,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await connection.query
      .updateTable('supportCounters')
      .set({ value: 1001 })
      .where('key', '=', 'taskNumber')
      .execute();
  },
  up: async ({ connection }) => {
    // An empty table starts over from 1; one with records keeps counting, as its numbers are already out.
    expect(await counter(connection, 'ticketNumber')).toBe(0);
    expect(await counter(connection, 'taskNumber')).toBe(1001);
    // A counter not created yet is left for its seed, which now starts it at 0.
    expect(await counter(connection, 'approvalNumber')).toBeUndefined();
  },
  down: async ({ connection }) => {
    expect(await counter(connection, 'ticketNumber')).toBe(1000);
    expect(await counter(connection, 'taskNumber')).toBe(1001);
  },
});
