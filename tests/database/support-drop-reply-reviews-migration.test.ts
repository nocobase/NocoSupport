import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 30, 9));

describeMigration('202611300300_drop_support_reply_reviews', {
  sources: [
    {
      packageName: 'support-drop-reply-reviews-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  before: async ({ connection }) => {
    const { query } = connection;
    await query
      .insertInto('companies')
      .values({
        id: 'company-1',
        name: 'Acme',
        ownerId: 'user-1',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await query
      .insertInto('contacts')
      .values({
        id: 'contact-1',
        name: 'Ann',
        companyId: 'company-1',
        ownerId: 'user-1',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await query
      .insertInto('services')
      .values({
        id: 'service-1',
        name: 'Standard',
        targets: JSON.stringify({}),
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    const substatus = await query
      .selectFrom('ticketSubstatuses')
      .select('id')
      .executeTakeFirst();
    if (!substatus)
      await query
        .insertInto('ticketSubstatuses')
        .values({
          id: 'substatus-1',
          status: 'open',
          key: 'open',
          createdAt: now,
          updatedAt: now,
        })
        .execute();
    await query
      .insertInto('tickets')
      .values({
        id: 'ticket-1',
        number: 1,
        title: 'Export fails',
        companyId: 'company-1',
        contactId: 'contact-1',
        serviceId: 'service-1',
        status: 'open',
        statusChangedAt: now,
        substatusId: substatus?.id ?? 'substatus-1',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    // Three replies the automatic reply sent itself: one reviewed poor, one reviewed poor that a person also marked
    // wrong, and one reviewed well but handed over by the customer.
    const replies = [
      ['entry-1', 'run-1'],
      ['entry-2', 'run-2'],
      ['entry-3', 'run-3'],
    ] as const;
    await query
      .insertInto('supportAgentRuns')
      .values([
        ...replies.map(([, id]) => ({
          id,
          capability: 'reply',
          ticketId: 'ticket-1',
          status: 'succeeded',
          settingVersion: 1,
          nextAttemptAt: now,
          createdAt: now,
          result: JSON.stringify({ sent: true }),
        })),
        ...replies.map(([entryId], index) => ({
          id: `review-${index + 1}`,
          capability: 'review',
          ticketId: 'ticket-1',
          status: 'succeeded',
          settingVersion: 1,
          sourceEntryId: entryId,
          nextAttemptAt: now,
          createdAt: now,
        })),
      ])
      .execute();
    await query
      .insertInto('ticketEntries')
      .values(
        replies.map(([id, agentRunId]) => ({
          id,
          ticketId: 'ticket-1',
          at: now,
          type: 'reply',
          actorType: 'agent',
          customerVisible: true,
          content: 'Try clearing the cache.',
          agentRunId,
        })),
      )
      .execute();
    await query
      .insertInto('supportReplyReviews')
      .values(
        replies.map(([entryId], index) => ({
          id: `rr-${index + 1}`,
          runId: `review-${index + 1}`,
          ticketId: 'ticket-1',
          entryId,
          authorType: 'agent',
          authorId: null,
          score: index === 2 ? 5 : 2,
          issues: '[]',
          createdAt: now,
        })),
      )
      .execute();
    await query
      .insertInto('supportAgentSuggestions')
      .values(
        (
          [
            ['s-1', 'run-1', null],
            ['s-2', 'run-2', 'user-1'],
            ['s-3', 'run-3', null],
          ] as const
        ).map(([id, runId, decidedById]) => ({
          id,
          runId,
          ticketId: 'ticket-1',
          action: 'customerReply',
          value: runId,
          reason: '',
          status: 'rejected',
          decidedById,
          decidedAt: now,
          createdAt: now,
        })),
      )
      .execute();
  },
  // Only the rejection the poor review made is undone; a person's stays, and so does the customer's handover.
  up: async ({ connection }) => {
    const { query } = connection;
    expect(
      (
        await query
          .selectFrom('supportAgentSuggestions')
          .select(['id', 'status', 'decidedAt'])
          .orderBy('id')
          .execute()
      ).map((row: { id: string; status: string; decidedAt: unknown }) => [
        row.id,
        row.status,
        row.decidedAt === null,
      ]),
    ).toEqual([
      ['s-1', 'sent', true],
      ['s-2', 'rejected', false],
      ['s-3', 'rejected', false],
    ]);
    expect(
      (
        await query
          .selectFrom('supportAgentRuns')
          .select('id')
          .orderBy('id')
          .execute()
      ).map((row: { id: string }) => row.id),
    ).toEqual(['run-1', 'run-2', 'run-3']);
    await expect(
      query.selectFrom('supportReplyReviews').select('id').execute(),
    ).rejects.toThrow();
  },
  down: async ({ connection }) => {
    expect(
      await connection.query
        .selectFrom('supportReplyReviews')
        .select('id')
        .execute(),
    ).toEqual([]);
  },
});
