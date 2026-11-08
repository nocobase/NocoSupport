import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mail-sent-copies-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const mail = (id: string, from: string) => ({
  id,
  mailboxId: 'box-1',
  dedupKey: id,
  messageId: id,
  state: 'ignored',
  reason: 'MAIL_FILTERED',
  snapshot: JSON.stringify({ message: { from: { address: from } } }),
  createdAt: new Date(),
});

describeMigration('202611080010_label_support_mail_sent_copies', {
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
      .values([
        mail('copy', 'Help@Example.test'),
        mail('bounce', 'mailer-daemon@example.test'),
      ])
      .execute();
  },
  up: async ({ connection }) => {
    // The mailbox's own copy takes its own reason; automatic mail keeps its.
    const rows = await connection.query
      .selectFrom('supportMailMessages')
      .select(['id', 'reason'])
      .orderBy('id')
      .execute();
    expect(rows).toEqual([
      { id: 'bounce', reason: 'MAIL_FILTERED' },
      { id: 'copy', reason: 'MAIL_SENT' },
    ]);
  },
  down: async ({ connection }) => {
    const rows = await connection.query
      .selectFrom('supportMailMessages')
      .select(['reason'])
      .execute();
    expect(rows.map((row) => row.reason)).toEqual([
      'MAIL_FILTERED',
      'MAIL_FILTERED',
    ]);
  },
});
