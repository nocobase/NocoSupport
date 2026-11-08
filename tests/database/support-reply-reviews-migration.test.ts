import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-reply-reviews-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611070090_create_support_reply_reviews', {
  sources,
  up: async ({ connection }) => {
    const { query } = connection;
    const review = (entryId: string) => ({
      id: randomUUID(),
      runId: randomUUID(),
      ticketId: 'ticket-1',
      entryId,
      authorType: 'agent',
      authorId: null,
      score: 4,
      issues: '[]',
      createdAt: new Date(),
    });
    const entryId = randomUUID();
    await query
      .insertInto('supportReplyReviews')
      .values(review(entryId))
      .execute();
    // One review per reply.
    await expect(
      query.insertInto('supportReplyReviews').values(review(entryId)).execute(),
    ).rejects.toThrow();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportReplyReviews').select('id').execute(),
    ).rejects.toThrow();
  },
});
