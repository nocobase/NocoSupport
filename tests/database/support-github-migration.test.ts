import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-github-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611060020_add_github_tasks', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('tasks').toHaveField('source', { nullable: false });
    await expectCollection('tasks').toHaveField('externalKey', {
      nullable: true,
    });
    await expectCollection('tasks').toHaveField('syncStatus', {
      nullable: true,
    });
    await expectCollection('supportGithubApps').toHaveField('token', {
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    const tasks = await expectCollection('tasks').toExist();
    expect(Object.keys(tasks.fields)).not.toContain('source');
    expect(Object.keys(tasks.fields)).not.toContain('externalKey');
  },
});
