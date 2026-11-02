import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-customer-accounts-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611030003_create_support_customer_accounts', {
  sources,
  up: async ({ expectCollection }) => {
    const accounts = await expectCollection(
      'supportCustomerAccounts',
    ).toExist();
    expect(Object.keys(accounts.fields).sort()).toEqual([
      'createdAt',
      'userId',
    ]);
    await expectCollection('supportCustomerAccounts').toHaveField('userId', {
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('supportCustomerAccounts').not.toExist();
    await expectCollection('contacts').toExist();
  },
});
