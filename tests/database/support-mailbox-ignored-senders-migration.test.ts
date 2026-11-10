import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mailbox-ignored-senders-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611100100_add_support_mailbox_ignored_senders', {
  sources,
  before: async ({ connection }) => {
    const now = new Date(Date.UTC(2026, 10, 1));
    await connection.query
      .insertInto('supportMailboxes')
      .values({
        id: 'box-1',
        serviceUserId: 'service-user-1',
        accountId: 'account-1',
        identityId: 'identity-1',
        address: 'help@example.test',
        displayName: 'Support',
        enabled: false,
        priority: 'normal',
        tagIds: JSON.stringify([]),
        acknowledge: false,
        ack: 'Received',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
  },
  up: async ({ connection }) => {
    // A mailbox from before ignores nobody by sender.
    const rows = await connection.query
      .selectFrom('supportMailboxes')
      .select(['id', 'ignoredSenders'])
      .execute();
    expect(rows).toEqual([{ id: 'box-1', ignoredSenders: null }]);
    await connection.query
      .updateTable('supportMailboxes')
      .set({ ignoredSenders: JSON.stringify(['@news.example.test']) })
      .where('id', '=', 'box-1')
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportMailboxes')
        .select('ignoredSenders')
        .execute(),
    ).rejects.toThrow();
    // The mailbox itself stays.
    expect(
      await connection.query
        .selectFrom('supportMailboxes')
        .select('id')
        .execute(),
    ).toEqual([{ id: 'box-1' }]);
  },
});
