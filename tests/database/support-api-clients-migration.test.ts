import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-api-clients-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611050005_create_support_api_clients', {
  sources,
  up: async ({ connection }) => {
    const { query } = connection;
    const now = new Date();
    await query
      .insertInto('supportApiClients')
      .values({
        id: 'client-1',
        name: 'ERP',
        companyId: 'company-1',
        serviceUserId: 'service-user-1',
        keyId: null,
        revokedAt: null,
        createdById: 'user-1',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    expect(
      await query.selectFrom('supportApiClients').select('id').execute(),
    ).toHaveLength(1);
    await query.selectFrom('tickets').select('externalId').execute();
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportApiClients').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('tickets').select('externalId').execute(),
    ).rejects.toThrow();
  },
});
