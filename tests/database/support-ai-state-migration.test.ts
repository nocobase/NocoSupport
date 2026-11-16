import path from 'node:path';
import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

describeMigration('202611160100_add_ticket_ai_state', {
  sources: [
    {
      packageName: 'support-ai-state-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection }) => {
    await connection.query
      .selectFrom('tickets')
      .select('problemType')
      .execute();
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
    await expect(
      connection.query.selectFrom('tickets').select('problemType').execute(),
    ).rejects.toThrow();
    await expect(
      connection.query
        .selectFrom('supportAgentRuns')
        .select(['trigger', 'trace'])
        .execute(),
    ).rejects.toThrow();
    await expect(
      connection.query
        .selectFrom('ticketEntries')
        .select('agentExecutionId')
        .execute(),
    ).rejects.toThrow();
  },
});
