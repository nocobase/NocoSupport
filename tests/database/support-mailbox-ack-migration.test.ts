import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { DatabaseConnection, MigrationSource } from '@nocobase/db';
import type { Knex } from 'knex';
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

async function checkMail(connection: DatabaseConnection) {
  const message = await connection.query
    .selectFrom('supportMailMessages')
    .select(['id', 'mailboxId', 'messageId'])
    .execute();
  expect(message).toEqual([
    { id: 'mail-1', mailboxId: 'box-zh', messageId: 'message-1' },
  ]);
  if (connection.dialect === 'sqlite') {
    const client = await connection.client<Knex>();
    expect(await client.raw('PRAGMA foreign_keys')).toEqual([
      { foreign_keys: 1 },
    ]);
    expect(await client.raw('PRAGMA foreign_key_check')).toEqual([]);
    expect(
      await client.raw('PRAGMA foreign_key_list(support_mail_messages)'),
    ).toContainEqual(
      expect.objectContaining({
        table: 'support_mailboxes',
        from: 'mailbox_id',
        to: 'id',
      }),
    );
  }
}

describeMigration('202611070070_merge_support_mailbox_ack', {
  sources,
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportMailboxes')
      .values([mailbox('box-en', 'en-US'), mailbox('box-zh', 'zh-CN')])
      .execute();
    await connection.query
      .insertInto('supportMailMessages')
      .values({
        id: 'mail-1',
        mailboxId: 'box-zh',
        dedupKey: 'key-1',
        messageId: 'message-1',
        state: 'pending',
        snapshot: JSON.stringify({}),
        createdAt: new Date(),
      })
      .execute();
  },
  up: async ({ connection }) => {
    await checkMail(connection);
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
    await checkMail(connection);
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
