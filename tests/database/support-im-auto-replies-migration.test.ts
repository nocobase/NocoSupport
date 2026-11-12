import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-im-auto-replies-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const row = (id: string) => ({
  id,
  provider: 'feishu',
  texts: JSON.stringify({ ack: { 'en-US': 'Got it: #{{number}}' } }),
  createdAt: new Date(),
  updatedAt: new Date(),
});

describeMigration('202611121500_create_support_im_auto_replies', {
  sources,
  up: async ({ connection }) => {
    await connection.query
      .insertInto('supportImAutoReplies')
      .values(row('r-1'))
      .execute();
    // One row for a channel.
    await expect(
      connection.query
        .insertInto('supportImAutoReplies')
        .values(row('r-2'))
        .execute(),
    ).rejects.toThrow();
    const [stored] = await connection.query
      .selectFrom('supportImAutoReplies')
      .select(['provider', 'ackEnabled'])
      .execute();
    expect(stored.provider).toBe('feishu');
    expect(Boolean(stored.ackEnabled)).toBe(true);
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportImAutoReplies')
        .select('id')
        .execute(),
    ).rejects.toThrow();
  },
});
