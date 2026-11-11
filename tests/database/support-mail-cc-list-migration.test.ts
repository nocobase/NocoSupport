import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mail-cc-list-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611110700_add_support_mail_cc_list', {
  sources,
  up: async ({ connection }) => {
    expect(
      await connection.query
        .selectFrom('supportMailThreads')
        .select(['id', 'cc'])
        .execute(),
    ).toEqual([]);
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportMailThreads').select('cc').execute(),
    ).rejects.toThrow();
    expect(
      await connection.query
        .selectFrom('supportMailThreads')
        .select('id')
        .execute(),
    ).toEqual([]);
  },
});
