import { fileURLToPath } from 'node:url';

import { validateMigrations } from '@nocobase/db';
import { describeMigration } from '@nocobase/app-testing/server';
import { describe, expect, it } from 'vitest';

const migrationsDirectory = fileURLToPath(
  new URL('../../database/migrations', import.meta.url),
);
const migrations = [
  {
    packageName: '@nocobase/app-plugin-messaging',
    directory: migrationsDirectory,
  },
];

describe('@nocobase/app-plugin-messaging', () => {
  it('loads its migrations', async () => {
    await expect(
      validateMigrations(migrationsDirectory),
    ).resolves.toBeInstanceOf(Array);
  });
});

const TABLES = [
  'messagingChats',
  'messagingThreads',
  'messagingInbound',
  'messagingOutbound',
  'messagingSenders',
] as const;

describeMigration('202612010100_messaging_create_tables', {
  sources: migrations,
  up: async ({ expectCollection }) => {
    for (const table of TABLES) {
      await expectCollection(table).toHaveField('platform', {
        type: 'string',
        nullable: false,
        length: 32,
      });
      await expectCollection(table).toHaveField('connectionId', {
        type: 'string',
        nullable: false,
        length: 64,
      });
    }
    await expectCollection('messagingChats').toHaveField('subjectId', {
      type: 'string',
      nullable: true,
    });
    await expectCollection('messagingThreads').toHaveField('subjectId', {
      type: 'string',
      nullable: false,
    });
    await expectCollection('messagingInbound').toHaveField('refusedFiles', {
      type: 'json',
      nullable: true,
    });
    await expectCollection('messagingOutbound').toHaveField('key', {
      type: 'string',
      nullable: false,
      length: 255,
    });
    await expectCollection('messagingOutbound').toHaveField('payload', {
      type: 'json',
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    for (const table of TABLES) await expectCollection(table).not.toExist();
  },
});
