import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-discord-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611060013_create_support_discord', {
  sources,
  up: async ({ connection }) => {
    await connection.query
      .selectFrom('supportDiscordApps')
      .select(['botToken', 'staffRoleIds', 'serviceUserId'])
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportDiscordApps').select('id').execute(),
    ).rejects.toThrow();
  },
});
