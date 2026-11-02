import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-demo-data-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611020005_create_support_demo_data', {
  sources,
  up: async ({ expectCollection }) => {
    const state = await expectCollection('supportDemoState').toExist();
    for (const field of [
      'id',
      'status',
      'language',
      'action',
      'progress',
      'error',
      'actorId',
      'accounts',
      'password',
      'startedAt',
      'importedAt',
      'heartbeatAt',
      'updatedAt',
    ])
      expect(Object.keys(state.fields)).toContain(field);
    await expectCollection('supportDemoState').toHaveField('status', {
      nullable: false,
    });
    await expectCollection('supportDemoRecords').toHaveField('recordId', {
      type: 'string',
      nullable: false,
    });
    await expectCollection('supportDemoRecords').toHaveIndex(
      ['collection', 'recordId'],
      { unique: true },
    );
  },
  down: async ({ expectCollection }) => {
    await expectCollection('supportDemoRecords').not.toExist();
    await expectCollection('supportDemoState').not.toExist();
    await expectCollection('mutationReceipts').toExist();
  },
});
