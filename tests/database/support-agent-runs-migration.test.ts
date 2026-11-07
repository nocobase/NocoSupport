import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-agent-runs-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611070010_create_support_agent_runs', {
  sources,
  up: async ({ connection }) => {
    await connection.query
      .selectFrom('supportAgentRuns')
      .select([
        'capability',
        'ticketId',
        'status',
        'settingVersion',
        'authorizedById',
        'modelService',
        'model',
        'attempts',
        'nextAttemptAt',
        'leaseUntil',
        'failureCode',
        'result',
        'startedAt',
        'finishedAt',
      ])
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportAgentRuns').select('id').execute(),
    ).rejects.toThrow();
  },
});
