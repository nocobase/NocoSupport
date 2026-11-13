import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-approval-comments-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611131600_create_support_approval_comments', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('approvalComments').toHaveField('approvalId', {
      nullable: false,
    });
    await expectCollection('approvalComments').toHaveField('authorId', {
      nullable: false,
    });
    await expectCollection('approvalComments').toHaveField('content', {
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('approvalComments').not.toExist();
  },
});
