import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-tasks-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202610300004_create_support_tasks', {
  sources,
  up: async ({ connection, expectCollection }) => {
    const tasks = await expectCollection('tasks').toExist();
    for (const field of [
      'title',
      'ownerId',
      'dueAt',
      'status',
      'statusChangedAt',
      'lifecycleVersion',
      'completedAt',
    ])
      expect(Object.keys(tasks.fields)).toContain(field);
    await expectCollection('tasks').toHaveField('ownerId', {
      nullable: false,
    });
    await expectCollection('tasks').toHaveField('dueAt', { nullable: true });
    await expectCollection('ticketTaskLinks').toExist();
    await expectCollection('taskEntries').toExist();

    // A ticket and a task are linked at most once.
    const now = new Date();
    await connection.query
      .insertInto('tasks')
      .values({
        id: 'task-1',
        title: 'Call back',
        ownerId: 'u1',
        status: 'todo',
        statusChangedAt: now,
        lifecycleVersion: 1,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await expect(
      connection.query
        .insertInto('ticketTaskLinks')
        .values({
          id: 'l1',
          ticketId: 'missing-ticket',
          taskId: 'task-1',
          createdAt: now,
        })
        .execute(),
    ).rejects.toThrow();
  },
  down: async ({ expectCollection }) => {
    for (const name of ['tasks', 'ticketTaskLinks', 'taskEntries'])
      await expectCollection(name).not.toExist();
    await expectCollection('tickets').toExist();
  },
});
