import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 25, 9));

describeMigration('202611250200_add_ticket_entry_deleted', {
  sources: [
    {
      packageName: 'support-ticket-entry-deleted-test',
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
    await query
      .insertInto('ticketEntries')
      .values([
        {
          id: 'message-1',
          ticketId: 'ticket-1',
          at: now,
          type: 'customerMessage',
          actorType: 'customer',
        },
        {
          id: 'note-1',
          ticketId: 'ticket-1',
          at: now,
          type: 'note',
          actorType: 'person',
          actorId: 'user-1',
          content: 'Checked the logs.',
        },
      ])
      .execute();
  },
  up: async ({ connection }) => {
    // Every entry so far was never deleted.
    expect(
      await connection.query
        .selectFrom('ticketEntries')
        .select(['id', 'deletedAt', 'deletedById'])
        .orderBy('id')
        .execute(),
    ).toEqual([
      { id: 'message-1', deletedAt: null, deletedById: null },
      { id: 'note-1', deletedAt: null, deletedById: null },
    ]);
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('ticketEntries').select('deletedAt').execute(),
    ).rejects.toThrow();
    // The rows stay, with their words.
    expect(
      await query
        .selectFrom('ticketEntries')
        .select(['id', 'content'])
        .orderBy('id')
        .execute(),
    ).toEqual([
      { id: 'message-1', content: null },
      { id: 'note-1', content: 'Checked the logs.' },
    ]);
  },
});
