import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mail-ignored-at-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const recorded = new Date('2026-11-01T08:00:00Z');

describeMigration('202611070110_add_support_mail_ignored_at', {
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
    for (const [id, state] of [
      ['ignored-1', 'ignored'],
      ['pending-1', 'pending'],
    ] as const)
      await connection.query
        .insertInto('supportMailMessages')
        .values({
          id,
          mailboxId: 'box-1',
          dedupKey: id,
          messageId: id,
          state,
          snapshot: JSON.stringify({}),
          createdAt: recorded,
        })
        .execute();
  },
  up: async ({ connection }) => {
    // Mail ignored before has the time it was recorded; mail still waiting has none.
    const rows = await connection.query
      .selectFrom('supportMailMessages')
      .select(['id', 'ignoredAt'])
      .orderBy('id')
      .execute();
    expect(rows.map((row) => [row.id, row.ignoredAt !== null])).toEqual([
      ['ignored-1', true],
      ['pending-1', false],
    ]);
    expect(new Date(String(rows[0]!.ignoredAt)).getTime()).toBe(
      recorded.getTime(),
    );
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportMailMessages')
        .select('ignoredAt')
        .execute(),
    ).rejects.toThrow();
  },
});
