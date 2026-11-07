import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mailbox-ack-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const mailbox = (id: string, locale: string) => ({
  id,
  serviceUserId: 'service-1',
  accountId: `account-${id}`,
  identityId: 'identity-1',
  address: `${id}@example.test`,
  displayName: 'Support',
  enabled: false,
  priority: 'normal',
  tagIds: JSON.stringify([]),
  acknowledge: true,
  ackEn: 'Received #{{number}}',
  ackZh: '已收到 #{{number}}',
  locale,
  createdAt: new Date(),
  updatedAt: new Date(),
});

describeMigration('202611070070_merge_support_mailbox_ack', {
  sources,
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportMailboxes')
      .values([mailbox('box-en', 'en-US'), mailbox('box-zh', 'zh-CN')])
      .execute();
  },
  up: async ({ connection }) => {
    // Each mailbox keeps the text it was sending.
    const rows = await connection.query
      .selectFrom('supportMailboxes')
      .select(['id', 'ack'])
      .orderBy('id')
      .execute();
    expect(rows).toEqual([
      { id: 'box-en', ack: 'Received #{{number}}' },
      { id: 'box-zh', ack: '已收到 #{{number}}' },
    ]);
    await expect(
      connection.query
        .selectFrom('supportMailboxes')
        .select('locale')
        .execute(),
    ).rejects.toThrow();
  },
  down: async ({ connection }) => {
    const rows = await connection.query
      .selectFrom('supportMailboxes')
      .select(['id', 'ackEn', 'ackZh', 'locale'])
      .orderBy('id')
      .execute();
    expect(rows[1]).toEqual({
      id: 'box-zh',
      ackEn: '已收到 #{{number}}',
      ackZh: '已收到 #{{number}}',
      locale: 'en-US',
    });
  },
});
