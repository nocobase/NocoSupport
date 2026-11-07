import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-agent-suggestions-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611070020_create_support_agent_suggestions', {
  sources,
  up: async ({ connection }) => {
    const { query } = connection;
    await query
      .selectFrom('supportAgentSuggestions')
      .select(['runId', 'ticketId', 'action', 'value', 'reason', 'status'])
      .execute();
    await query.selectFrom('ticketEntries').select('agentRunId').execute();
    await query
      .selectFrom('supportAgentRuns')
      .select(['sourceEntryId', 'skillVersion'])
      .execute();
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportAgentSuggestions').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('ticketEntries').select('agentRunId').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('supportAgentRuns').select('skillVersion').execute(),
    ).rejects.toThrow();
  },
});
