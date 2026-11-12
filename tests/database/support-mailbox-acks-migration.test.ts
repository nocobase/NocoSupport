import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mailbox-acks-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611121200_add_support_mailbox_acks', {
  sources,
  up: async ({ connection }) => {
    expect(
      await connection.query
        .selectFrom('supportMailboxes')
        .select(['id', 'acks'])
        .execute(),
    ).toEqual([]);
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportMailboxes').select('acks').execute(),
    ).rejects.toThrow();
    expect(
      await connection.query
        .selectFrom('supportMailboxes')
        .select('id')
        .execute(),
    ).toEqual([]);
  },
});
