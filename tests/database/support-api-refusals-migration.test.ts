import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

describeMigration('202611190100_create_support_api_refusals', {
  sources: [
    {
      packageName: 'support-api-refusals-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection }) => {
    await connection.query
      .selectFrom('supportApiRefusals')
      .select([
        'id',
        'clientId',
        'at',
        'operation',
        'status',
        'reason',
        'field',
      ])
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportApiRefusals').select('id').execute(),
    ).rejects.toThrow();
    // The table it refers to is left as it was.
    await connection.query
      .selectFrom('supportApiClients')
      .select('id')
      .execute();
  },
});
