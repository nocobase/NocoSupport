import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 25, 9));

describeMigration('202611250300_take_merged_tickets_out_of_groups', {
  sources: [
    {
      packageName: 'support-take-merged-tickets-out-of-groups-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  // Places can only be removed, so there is nothing to roll back to.
  reversible: false,
  // Ticket 1 was merged into ticket 2 while it stood in two groups: one with tickets 2 and 3, one with ticket 4 alone.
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
    for (const number of [1, 2, 3, 4])
      await query
        .insertInto('tickets')
        .values({
          id: `ticket-${number}`,
          number,
          title: `Reminders sent twice ${number}`,
          companyId: 'company-1',
          contactId: 'contact-1',
          serviceId: 'service-1',
          status: 'open',
          statusChangedAt: now,
          substatusId: substatus?.id ?? 'substatus-1',
          mergedIntoId: number === 1 ? 'ticket-2' : null,
          createdAt: now,
          updatedAt: now,
        })
        .execute();
    for (const id of ['group-1', 'group-2'])
      await query
        .insertInto('supportAgentGroups')
        .values({
          id,
          runId: 'run-1',
          theme: 'Reminders sent twice',
          reason: 'Each says the morning reminder arrives twice.',
          taskId: null,
          createdAt: now,
        })
        .execute();
    await query
      .insertInto('supportAgentSuggestions')
      .values(
        (
          [
            ['place-1', 'ticket-1', 'group-1'],
            ['place-2', 'ticket-2', 'group-1'],
            ['place-3', 'ticket-3', 'group-1'],
            ['place-4', 'ticket-1', 'group-2'],
            ['place-5', 'ticket-4', 'group-2'],
          ] as const
        ).map(([id, ticketId, value]) => ({
          id,
          runId: 'run-1',
          ticketId,
          action: 'linkTask',
          value,
          reason: 'Same problem.',
          status: 'pending',
          createdAt: now,
        })),
      )
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    // The merged ticket stands in no group; the group of three keeps the other two.
    const places = await query
      .selectFrom('supportAgentSuggestions')
      .select(['id'])
      .where('action', '=', 'linkTask')
      .orderBy('id')
      .execute();
    expect(places.map((row: { id: string }) => row.id)).toEqual([
      'place-2',
      'place-3',
    ]);
    // The group left with one ticket is no group.
    const groups = await query
      .selectFrom('supportAgentGroups')
      .select('id')
      .orderBy('id')
      .execute();
    expect(groups.map((row: { id: string }) => row.id)).toEqual(['group-1']);
  },
});
