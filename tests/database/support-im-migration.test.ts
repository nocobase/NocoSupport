import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-im-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const message = {
  id: 'a',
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

describeMigration('202611060010_generalize_support_im', {
  sources,
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportFeishuMessages')
      .values({ ...message, senderOpenId: 'ou_1' })
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    // What Feishu already held moves along, as Feishu's.
    const rows = await query
      .selectFrom('supportImMessages')
      .select(['provider', 'senderId'])
      .execute();
    expect(rows).toEqual([{ provider: 'feishu', senderId: 'ou_1' }]);
    await query.selectFrom('supportSlackApps').select('id').execute();
    for (const table of [
      'supportImGroups',
      'supportImThreads',
      'supportImDeliveries',
    ])
      await query.selectFrom(table).select('provider').execute();
    await expect(
      query.selectFrom('supportFeishuMessages').select('id').execute(),
    ).rejects.toThrow();
    // Slack's rows go on the way back, and Feishu's stay as they were.
    await query
      .insertInto('supportImMessages')
      .values({ ...message, id: 'b', messageId: 'C1:1.1', provider: 'slack' })
      .execute();
  },
  down: async ({ connection }) => {
    const { query } = connection;
    const rows = await query
      .selectFrom('supportFeishuMessages')
      .select(['id', 'senderOpenId'])
      .execute();
    expect(rows).toEqual([{ id: 'a', senderOpenId: 'ou_1' }]);
    await expect(
      query.selectFrom('supportSlackApps').select('id').execute(),
    ).rejects.toThrow();
  },
});
