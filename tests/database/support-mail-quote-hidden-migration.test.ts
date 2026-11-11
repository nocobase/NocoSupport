import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mail-quote-hidden-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611110500_add_support_mail_quote_hidden', {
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
    // Mail recorded before went in with its quote.
    const rows = await connection.query
      .selectFrom('supportMailMessages')
      .select(['id', 'quoteHidden'])
      .execute();
    expect(rows.map((r) => [r.id, Boolean(r.quoteHidden)])).toEqual([
      ['mail-1', false],
    ]);
    await connection.query
      .updateTable('supportMailMessages')
      .set({ quoteHidden: true })
      .where('id', '=', 'mail-1')
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportMailMessages')
        .select('quoteHidden')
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
