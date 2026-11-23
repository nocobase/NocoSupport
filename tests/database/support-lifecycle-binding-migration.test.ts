import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 23, 9));

describeMigration('202611230100_bind_lifecycle_definitions', {
  sources: [
    {
      packageName: 'support-lifecycle-binding-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  // A ticket with what refers to it: on an empty database dropping the fields again cannot fail on a foreign key.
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
      .values({
        id: 'message-1',
        ticketId: 'ticket-1',
        at: now,
        type: 'customerMessage',
        actorType: 'customer',
      })
      .execute();
  },
  up: async ({ connection, expectCollection }) => {
    for (const collection of ['tickets', 'tasks', 'approvals'])
      await expectCollection(collection).toHaveField('lifecycleDefinition', {
        nullable: true,
      });
    await expectCollection('tickets').toHaveField('lifecycleDueAt', {
      nullable: true,
    });
    // The ticket already there is bound to the definition that created it, and is not due anything yet.
    expect(
      await connection.query
        .selectFrom('tickets')
        .select(['id', 'lifecycleDefinition', 'lifecycleDueAt'])
        .execute(),
    ).toEqual([
      { id: 'ticket-1', lifecycleDefinition: 'tickets', lifecycleDueAt: null },
    ]);
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('tickets').select('lifecycleDefinition').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('tickets').select('lifecycleDueAt').execute(),
    ).rejects.toThrow();
    // The ticket and what refers to it are kept.
    expect(await query.selectFrom('tickets').select('id').execute()).toEqual([
      { id: 'ticket-1' },
    ]);
    expect(
      await query.selectFrom('ticketEntries').select('id').execute(),
    ).toEqual([{ id: 'message-1' }]);
  },
});
