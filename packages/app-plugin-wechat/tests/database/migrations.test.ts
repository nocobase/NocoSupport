import { fileURLToPath } from 'node:url';

import { validateMigrations } from '@nocobase/db';
import { describeMigration } from '@nocobase/app-testing/server';
import { describe, expect, it } from 'vitest';

const migrationsDirectory = fileURLToPath(
  new URL('../../database/migrations', import.meta.url),
);

describe('@nocobase/app-plugin-wechat', () => {
  it('loads its migrations', async () => {
    await expect(
      validateMigrations(migrationsDirectory),
    ).resolves.toBeInstanceOf(Array);
  });
});

describeMigration('202612010001_wechat_create_tables', {
  sources: [
    {
      packageName: '@nocobase/app-plugin-wechat',
      directory: migrationsDirectory,
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('wechatCursors').toHaveField('connectionId', {
      type: 'string',
      nullable: false,
      length: 64,
    });
    await expectCollection('wechatCursors').toHaveField('openKfId', {
      type: 'string',
      nullable: false,
      length: 64,
    });
    await expectCollection('wechatCursors').toHaveField('cursor', {
      type: 'string',
      nullable: false,
      length: 255,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('wechatCursors').not.toExist();
  },
});
