import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 30, 9));

const run = (id: string, evalSet: string) => ({
  id,
  evalSet,
  environment: 'page',
  runs: 1,
  cases: 1,
  minPass: 80,
  passedGate: true,
  status: 'passed',
  startedAt: now,
  finishedAt: now,
  outcomes: '[]',
});

describeMigration('202611300500_delete_retired_eval_sets', {
  sources: [
    {
      packageName: 'support-delete-retired-eval-sets-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportEvalRuns')
      .values([
        run('r-1', 'reply-review'),
        run('r-2', 'follow-up'),
        run('r-3', 'reply-draft'),
      ])
      .execute();
  },
  // Only the two sets whose skills are gone lose their evaluations.
  up: async ({ connection }) => {
    expect(
      (
        await connection.query
          .selectFrom('supportEvalRuns')
          .select('evalSet')
          .execute()
      ).map((row: { evalSet: string }) => row.evalSet),
    ).toEqual(['reply-draft']);
  },
  down: async ({ connection }) => {
    expect(
      await connection.query
        .selectFrom('supportEvalRuns')
        .select('id')
        .execute(),
    ).toHaveLength(1);
  },
});
