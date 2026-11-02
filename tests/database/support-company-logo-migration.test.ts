import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-company-logo-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611030002_add_company_logo', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('companies').toHaveField('logoFileId', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    const companies = await expectCollection('companies').toExist();
    expect(Object.keys(companies.fields)).not.toContain('logoFileId');
    expect(Object.keys(companies.fields)).toContain('linkedin');
  },
});
