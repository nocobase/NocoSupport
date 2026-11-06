import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-whatsapp-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611060011_create_support_whatsapp', {
  sources,
  up: async ({ connection }) => {
    await connection.query
      .selectFrom('supportWhatsappApps')
      .select('id')
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportWhatsappApps').select('id').execute(),
    ).rejects.toThrow();
  },
});
