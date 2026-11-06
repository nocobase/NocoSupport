import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-feishu-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const TABLES = [
  'supportFeishuApps',
  'supportFeishuGroups',
  'supportFeishuThreads',
  'supportFeishuMessages',
  'supportFeishuDeliveries',
];

describeMigration('202611060002_create_support_feishu', {
  sources,
  up: async ({ connection }) => {
    for (const table of TABLES)
      await connection.query.selectFrom(table).select('id').execute();
    // A message is stored once, whatever Feishu sends again.
    const message = {
      messageId: 'om_1',
      chatId: 'oc_1',
      rootMessageId: 'om_1',
      fromOwnTenant: false,
      mentionsBot: true,
      messageType: 'text',
      content: '{}',
      state: 'pending',
      attempts: 0,
      createdAt: new Date(),
    };
    await connection.query
      .insertInto('supportFeishuMessages')
      .values({ id: 'a', ...message })
      .execute();
    await expect(
      connection.query
        .insertInto('supportFeishuMessages')
        .values({ id: 'b', ...message })
        .execute(),
    ).rejects.toThrow();
  },
  down: async ({ connection }) => {
    for (const table of TABLES)
      await expect(
        connection.query.selectFrom(table).select('id').execute(),
      ).rejects.toThrow();
  },
});
