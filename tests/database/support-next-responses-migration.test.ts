import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-next-responses-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611050001_create_ticket_next_responses', {
  sources,
  up: async ({ connection, expectCollection }) => {
    const rounds = await expectCollection('ticketNextResponses').toExist();
    for (const field of ['ticketId', 'startedAt', 'dueAt', 'endedAt', 'late'])
      expect(Object.keys(rounds.fields)).toContain(field);
    // A round belongs to a ticket that exists.
    const now = new Date();
    await expect(
      connection.query
        .insertInto('ticketNextResponses')
        .values({
          id: 'round-1',
          ticketId: 'no-such-ticket',
          startedAt: now,
          dueAt: now,
          endedAt: now,
          late: false,
        })
        .execute(),
    ).rejects.toThrow();
  },
  down: async ({ expectCollection }) => {
    await expectCollection('ticketNextResponses').not.toExist();
    await expectCollection('tickets').toExist();
  },
});
