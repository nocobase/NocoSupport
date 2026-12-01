import { fileURLToPath } from 'node:url';

import { validateMigrations } from '@nocobase/db';
import { describeMigration } from '@nocobase/app-testing/server';
import { describe, expect, it } from 'vitest';

const migrationsDirectory = fileURLToPath(
  new URL('../../database/migrations', import.meta.url),
);

describe('@nocobase/app-plugin-teams', () => {
  it('loads its migrations', async () => {
    await expect(
      validateMigrations(migrationsDirectory),
    ).resolves.toBeInstanceOf(Array);
  });
});

describeMigration('202612010001_teams_create_tables', {
  sources: [
    {
      packageName: '@nocobase/app-plugin-teams',
      directory: migrationsDirectory,
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('teamsChannels').toHaveField('connectionId', {
      type: 'string',
      nullable: false,
      length: 64,
    });
    await expectCollection('teamsChannels').toHaveField('serviceUrl', {
      type: 'string',
      nullable: false,
      length: 512,
    });
    await expectCollection('teamsChannels').toHaveField('teamId', {
      type: 'string',
      nullable: true,
    });
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('teamsChannels').select('id').execute(),
    ).rejects.toThrow();
  },
});
