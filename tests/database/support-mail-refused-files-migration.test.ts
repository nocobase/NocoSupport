import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mail-refused-files-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611110400_add_support_mail_refused_files', {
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
    await connection.query
      .insertInto('supportMailMessages')
      .values({
        id: 'mail-1',
        mailboxId: 'box-1',
        dedupKey: 'mail-1',
        messageId: 'mail-1',
        state: 'pending',
        reason: 'MAIL_SENDER_UNKNOWN',
        snapshot: JSON.stringify({ message: { text: 'Hello' } }),
        createdAt: now,
      })
      .execute();
  },
  up: async ({ connection }) => {
    // Mail recorded before left nothing out.
    const rows = await connection.query
      .selectFrom('supportMailMessages')
      .select(['id', 'refusedFiles'])
      .execute();
    expect(rows).toEqual([{ id: 'mail-1', refusedFiles: null }]);
    await connection.query
      .updateTable('supportMailMessages')
      .set({
        refusedFiles: JSON.stringify([
          { name: 'page.html', reason: 'FILE_TYPE_BLOCKED' },
        ]),
      })
      .where('id', '=', 'mail-1')
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportMailMessages')
        .select('refusedFiles')
        .execute(),
    ).rejects.toThrow();
    // The mail itself stays.
    expect(
      await connection.query
        .selectFrom('supportMailMessages')
        .select('id')
        .execute(),
    ).toEqual([{ id: 'mail-1' }]);
  },
});
