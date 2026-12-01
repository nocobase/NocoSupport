import { fileURLToPath } from 'node:url';

import { validateMigrations } from '@nocobase/db';
import { describeMigration } from '@nocobase/app-testing/server';
import { describe, expect, it } from 'vitest';

const migrationsDirectory = fileURLToPath(
  new URL('../../database/migrations', import.meta.url),
);

describe('@nocobase/app-plugin-whatsapp migrations', () => {
  it('loads its migrations', async () => {
    await expect(validateMigrations(migrationsDirectory)).resolves.toHaveLength(
      1,
    );
  });
});

describeMigration('202612010001_whatsapp_create_tables', {
  sources: [
    {
      packageName: '@nocobase/app-plugin-whatsapp',
      directory: migrationsDirectory,
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('whatsappTemplates').toHaveField('connectionId', {
      type: 'string',
      nullable: false,
      length: 64,
    });
    await expectCollection('whatsappTemplates').toHaveField('templateId', {
      type: 'string',
      nullable: false,
    });
    await expectCollection('whatsappTemplates').toHaveField('components', {
      type: 'json',
      nullable: false,
    });
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('whatsappTemplates').select('id').execute(),
    ).rejects.toThrow();
  },
});
