import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-webhooks-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611060001_create_support_webhooks', {
  sources,
  up: async ({ connection }) => {
    const { query } = connection;
    await query
      .selectFrom('supportApiClients')
      .select([
        'webhookUrl',
        'webhookSecret',
        'webhookEvents',
        'webhookEnabled',
      ])
      .execute();
    await query.selectFrom('supportWebhookDeliveries').select('id').execute();
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportWebhookDeliveries').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('supportApiClients').select('webhookUrl').execute(),
    ).rejects.toThrow();
  },
});
