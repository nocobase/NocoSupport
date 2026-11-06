import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-form-requests-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611060015_create_support_form_requests', {
  sources,
  up: async ({ connection }) => {
    await connection.query
      .selectFrom('supportFormRequests')
      .select(['email', 'clientAddress', 'state', 'ticketId'])
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportFormRequests').select('id').execute(),
    ).rejects.toThrow();
  },
});
