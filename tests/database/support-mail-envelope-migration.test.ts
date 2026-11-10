import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mail-envelope-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const json = (value: unknown): unknown =>
  typeof value === 'string' ? JSON.parse(value) : value;

describeMigration('202611100010_add_support_mail_envelope', {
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
    const mail = (id: string, outcome: string | null, state: string) => ({
      id,
      mailboxId: 'box-1',
      dedupKey: id,
      messageId: id,
      state,
      reason: null,
      outcome,
      snapshot: JSON.stringify({
        message: {
          from: { address: ` ${id}@example.test `, name: 'Ada' },
          cc: [{ address: 'cc@example.test' }, { address: '' }],
          text: 'Hello',
        },
      }),
      createdAt: now,
    });
    await connection.query
      .insertInto('supportMailMessages')
      .values([
        mail('created', 'created', 'processed'),
        mail('added', 'added', 'processed'),
        mail('waiting', null, 'pending'),
      ])
      .execute();
  },
  up: async ({ connection }) => {
    const rows = await connection.query
      .selectFrom('supportMailMessages')
      .select(['id', 'envelope'])
      .orderBy('id')
      .execute();
    // Mail in a ticket takes its sender and Cc from its snapshot; mail in none takes nothing.
    expect(rows.map((row) => [row.id, json(row.envelope)])).toEqual([
      [
        'added',
        {
          from: { address: 'added@example.test', name: 'Ada' },
          cc: [{ address: 'cc@example.test' }],
        },
      ],
      [
        'created',
        {
          from: { address: 'created@example.test', name: 'Ada' },
          cc: [{ address: 'cc@example.test' }],
        },
      ],
      ['waiting', null],
    ]);
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportMailMessages')
        .select('envelope')
        .execute(),
    ).rejects.toThrow();
    expect(
      await connection.query
        .selectFrom('supportMailMessages')
        .select('id')
        .orderBy('id')
        .execute(),
    ).toEqual([{ id: 'added' }, { id: 'created' }, { id: 'waiting' }]);
  },
});
