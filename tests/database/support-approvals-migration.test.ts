import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-approvals-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202610300008_create_support_approvals', {
  sources,
  up: async ({ connection, expectCollection }) => {
    const approvals = await expectCollection('approvals').toExist();
    for (const field of [
      'number',
      'itemId',
      'ticketId',
      'amount',
      'applicantId',
      'approverId',
      'approverSource',
      'ruleId',
      'status',
      'statusChangedAt',
      'lifecycleVersion',
      'submittedAt',
      'decidedAt',
      'decisionComment',
    ])
      expect(Object.keys(approvals.fields)).toContain(field);
    await expectCollection('approvals').toHaveField('approverId', {
      nullable: true,
    });
    await expectCollection('approvalRules').toHaveField('itemId', {
      nullable: true,
    });
    await expectCollection('approvalItems').toExist();
    // Item keys are unique.
    const now = new Date();
    const item = (id: string) => ({
      id,
      key: 'refund',
      builtIn: true,
      sort: 0,
      enabled: true,
      createdAt: now,
      updatedAt: now,
      version: 1,
    });
    await connection.query
      .insertInto('approvalItems')
      .values(item('a'))
      .execute();
    await expect(
      connection.query.insertInto('approvalItems').values(item('b')).execute(),
    ).rejects.toThrow();
  },
  down: async ({ expectCollection }) => {
    for (const name of ['approvals', 'approvalRules', 'approvalItems'])
      await expectCollection(name).not.toExist();
    await expectCollection('tickets').toExist();
  },
});
