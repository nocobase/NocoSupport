import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-task-external-assignee-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611110300_add_task_external_assignee', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('tasks').toHaveField('externalAssignee', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    const tasks = await expectCollection('tasks').toExist();
    expect(Object.keys(tasks.fields)).not.toContain('externalAssignee');
  },
});
