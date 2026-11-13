import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-approval-activities-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611132300_create_support_approval_activities', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('approvalActivities').toHaveField('approvalId', {
      nullable: false,
    });
    await expectCollection('approvalActivities').toHaveField('actorId', {
      nullable: false,
    });
    await expectCollection('approvalActivities').toHaveField('action', {
      nullable: false,
    });
    await expectCollection('approvalActivities').toHaveField('changes', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('approvalActivities').not.toExist();
  },
});
