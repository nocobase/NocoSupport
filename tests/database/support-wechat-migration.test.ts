import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-wechat-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611060016_create_support_wechat', {
  sources,
  up: async ({ connection }) => {
    const { query } = connection;
    await query
      .selectFrom('supportWechatApps')
      .select(['corpId', 'appSecret', 'callbackToken', 'encodingAesKey'])
      .execute();
    await query
      .selectFrom('supportWechatCursors')
      .select(['openKfId', 'cursor'])
      .execute();
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportWechatApps').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('supportWechatCursors').select('openKfId').execute(),
    ).rejects.toThrow();
  },
});
