import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-whatsapp-templates-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611060012_create_support_whatsapp_templates', {
  sources,
  up: async ({ connection }) => {
    const { query } = connection;
    await query.selectFrom('supportWhatsappTemplates').select('id').execute();
    await query.selectFrom('supportWhatsappApps').select('wabaId').execute();
    await query.selectFrom('supportImDeliveries').select('payload').execute();
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportWhatsappTemplates').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('supportWhatsappApps').select('wabaId').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('supportImDeliveries').select('payload').execute(),
    ).rejects.toThrow();
  },
});
