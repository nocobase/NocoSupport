import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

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
  up: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('tickets').select('problemType').execute(),
    ).rejects.toThrow();
    // What the same migration left: the run's trigger and trace, and an entry's execution.
    await connection.query
      .selectFrom('supportAgentRuns')
      .select(['trigger', 'trace'])
      .execute();
    await connection.query
      .selectFrom('ticketEntries')
      .select('agentExecutionId')
      .execute();
  },
  down: async ({ connection }) => {
    await connection.query
      .selectFrom('tickets')
      .select('problemType')
      .execute();
  },
});
