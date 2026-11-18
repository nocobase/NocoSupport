import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 18, 9));

describeMigration('202611180100_drop_ticket_problem_type', {
  sources: [
    {
      packageName: 'support-drop-problem-type-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  // A ticket with what refers to it: on an empty database dropping the field cannot fail on a foreign key.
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
        problemType: 'bug',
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
          id: 'typed-1',
          ticketId: 'ticket-1',
          at: now,
          type: 'activity',
          actorType: 'person',
          action: 'problemTypeChanged',
        },
        {
          id: 'tagged-1',
          ticketId: 'ticket-1',
          at: now,
          type: 'activity',
          actorType: 'person',
          action: 'tagsChanged',
        },
      ])
      .execute();
    await query
      .insertInto('supportAgentRuns')
      .values({
        id: 'run-1',
        capability: 'triage',
        ticketId: 'ticket-1',
        status: 'succeeded',
        settingVersion: 1,
        nextAttemptAt: now,
        createdAt: now,
      })
      .execute();
    await query
      .insertInto('supportAgentSuggestions')
      .values(
        (
          [
            ['type-1', 'setProblemType', 'bug'],
            ['priority-1', 'setPriority', 'high'],
          ] as const
        ).map(([id, action, value]) => ({
          id,
          runId: 'run-1',
          ticketId: 'ticket-1',
          action,
          value,
          reason: 'It stopped working.',
          status: 'pending',
          createdAt: now,
        })),
      )
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('tickets').select('problemType').execute(),
    ).rejects.toThrow();
    // The ticket and what refers to it are kept; only what the field produced is gone.
    expect(await query.selectFrom('tickets').select('id').execute()).toEqual([
      { id: 'ticket-1' },
    ]);
    expect(
      (
        await query
          .selectFrom('ticketEntries')
          .select('id')
          .orderBy('id')
          .execute()
      ).map((row) => row.id),
    ).toEqual(['message-1', 'tagged-1']);
    expect(
      (
        await query.selectFrom('supportAgentSuggestions').select('id').execute()
      ).map((row) => row.id),
    ).toEqual(['priority-1']);
  },
  down: async ({ connection }) => {
    expect(
      await connection.query
        .selectFrom('tickets')
        .select(['id', 'problemType'])
        .execute(),
    ).toEqual([{ id: 'ticket-1', problemType: null }]);
  },
});
