import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mail-ignored-by-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611131800_add_support_mail_ignored_by', {
  sources,
  before: async ({ connection }) => {
    const now = new Date();
    await connection.query
      .insertInto('supportMailboxes')
      .values({
        id: 'box-1',
        serviceUserId: 'service-1',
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
    await connection.query
      .insertInto('supportMailMessages')
      .values({
        id: 'ignored-1',
        mailboxId: 'box-1',
        dedupKey: 'ignored-1',
        messageId: 'ignored-1',
        state: 'ignored',
        ignoredAt: now,
        snapshot: JSON.stringify({}),
        createdAt: now,
      })
      .execute();
  },
  up: async ({ connection }) => {
    // Mail ignored before this has nobody named; who ignores mail from now on is kept.
    const row = await connection.query
      .selectFrom('supportMailMessages')
      .select(['id', 'ignoredById'])
      .executeTakeFirstOrThrow();
    expect(row).toEqual({ id: 'ignored-1', ignoredById: null });
    await connection.query
      .updateTable('supportMailMessages')
      .set({ ignoredById: 'user-1' })
      .where('id', '=', 'ignored-1')
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportMailMessages')
        .select('ignoredById')
        .execute(),
    ).rejects.toThrow();
  },
});
