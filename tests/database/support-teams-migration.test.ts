import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-teams-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611060014_create_support_teams', {
  sources,
  up: async ({ connection }) => {
    const { query } = connection;
    await query
      .selectFrom('supportTeamsApps')
      .select(['appSecret', 'tenantId', 'lastActivityAt'])
      .execute();
    await query
      .selectFrom('supportTeamsChannels')
      .select(['chatId', 'serviceUrl', 'teamId'])
      .execute();
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportTeamsApps').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('supportTeamsChannels').select('chatId').execute(),
    ).rejects.toThrow();
  },
});
