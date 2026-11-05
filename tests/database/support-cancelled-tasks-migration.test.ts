import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-cancelled-tasks-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611050004_complete_cancelled_tasks', {
  sources,
  // Nothing to read back on empty tables: this runs its statements and leaves the table as it was.
  up: async ({ connection, expectCollection }) => {
    await expectCollection('tasks').toExist();
    const left = await connection.query
      .selectFrom('tasks')
      .select('id')
      .where('status', '=', 'cancelled')
      .execute();
    expect(left).toEqual([]);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('tasks').toExist();
  },
});
