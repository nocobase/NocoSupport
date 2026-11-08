import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-mail-processing-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const at = (minutes: number) => new Date(Date.UTC(2026, 10, 1, 9, minutes));

const ticket = (id: string, number: number) => ({
  id,
  number,
  title: `Ticket ${number}`,
  companyId: 'company-1',
  contactId: 'contact-1',
  serviceId: 'service-1',
  status: 'new',
  statusChangedAt: at(0),
  substatusId: 'substatus-1',
  createdAt: at(0),
  updatedAt: at(0),
});

const entry = (
  id: string,
  ticketId: string,
  minutes: number,
  type: string,
) => ({
  id,
  ticketId,
  at: at(minutes),
  type,
  actorType: type === 'activity' ? 'system' : 'customer',
});

const mail = (
  id: string,
  state: string,
  ticketId: string | null,
  entryId: string | null,
) => ({
  id,
  mailboxId: 'box-1',
  dedupKey: id,
  messageId: id,
  state,
  reason: state === 'processed' ? null : 'MAIL_SENDER_UNKNOWN',
  ticketId,
  entryId,
  snapshot: JSON.stringify({ message: { from: { address: 'a@b.test' } } }),
  createdAt: at(5),
});

describeMigration('202611080020_add_support_mail_processing', {
  sources,
  before: async ({ connection }) => {
    const { query } = connection;
    const now = at(0);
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
    await query
      .insertInto('ticketSubstatuses')
      .values({
        id: 'substatus-1',
        status: 'new',
        key: 'new',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await query
      .insertInto('tickets')
      .values([ticket('ticket-1', 1), ticket('ticket-2', 2)])
      .execute();
    await query
      .insertInto('ticketEntries')
      .values([
        // Opened by mail: the activity before it does not count as the first message.
        entry('activity-1', 'ticket-1', 0, 'activity'),
        entry('opening', 'ticket-1', 1, 'customerMessage'),
        // Opened another way, the mail added later.
        entry('first', 'ticket-2', 1, 'customerMessage'),
        entry('later', 'ticket-2', 9, 'customerMessage'),
      ])
      .execute();
    await query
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
    await query
      .insertInto('supportMailMessages')
      .values([
        mail('created', 'processed', 'ticket-1', 'opening'),
        mail('added', 'processed', 'ticket-2', 'later'),
        mail('waiting', 'pending', null, null),
      ])
      .execute();
  },
  up: async ({ connection }) => {
    const rows = await connection.query
      .selectFrom('supportMailMessages')
      .select(['id', 'outcome', 'processedAt', 'processedById'])
      .orderBy('id')
      .execute();
    // What the tickets tell is kept; who claimed it was never recorded.
    expect(
      rows.map((row) => ({
        id: row.id,
        outcome: row.outcome,
        processed: row.processedAt != null,
        processedById: row.processedById,
      })),
    ).toEqual([
      { id: 'added', outcome: 'added', processed: true, processedById: null },
      {
        id: 'created',
        outcome: 'created',
        processed: true,
        processedById: null,
      },
      { id: 'waiting', outcome: null, processed: false, processedById: null },
    ]);
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportMailMessages')
        .select('outcome')
        .execute(),
    ).rejects.toThrow();
  },
});
