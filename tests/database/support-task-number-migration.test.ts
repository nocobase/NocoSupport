import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-task-number-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611060002_add_task_number', {
  sources,
  up: async ({ connection, expectCollection }) => {
    await expectCollection('tasks').toHaveField('number', { nullable: false });
    // No tasks yet: the counter starts so that the first one is 1001.
    const counter = await connection.query
      .selectFrom('supportCounters')
      .select('value')
      .where('key', '=', 'taskNumber')
      .executeTakeFirst();
    expect(Number(counter?.value)).toBe(1000);

    const now = new Date();
    const task = (id: string, number: number) => ({
      id,
      number,
      title: id,
      ownerId: 'u1',
      status: 'todo',
      statusChangedAt: now,
      lifecycleVersion: 1,
      createdAt: now,
      updatedAt: now,
    });
    await connection.query
      .insertInto('tasks')
      .values(task('task-1', 1001))
      .execute();
    // A number is one task's alone.
    await expect(
      connection.query
        .insertInto('tasks')
        .values(task('task-2', 1001))
        .execute(),
    ).rejects.toThrow();
    await connection.query
      .deleteFrom('tasks')
      .where('id', '=', 'task-1')
      .execute();
  },
  down: async ({ connection, expectCollection }) => {
    const tasks = await expectCollection('tasks').toExist();
    expect(Object.keys(tasks.fields)).not.toContain('number');
    const counter = await connection.query
      .selectFrom('supportCounters')
      .select('value')
      .where('key', '=', 'taskNumber')
      .executeTakeFirst();
    expect(counter).toBeUndefined();
  },
});
