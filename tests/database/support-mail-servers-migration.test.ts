import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mail-servers-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611070030_create_support_mail_servers', {
  sources,
  up: async ({ connection }) => {
    await connection.query
      .selectFrom('supportMailServers')
      .select(['key', 'imapHost', 'smtpPort', 'sentCopyMode'])
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportMailServers').select('id').execute(),
    ).rejects.toThrow();
  },
});
