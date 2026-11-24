import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 24, 9));

const sets = async (
  connection: { query: any },
  table: string,
): Promise<string[]> =>
  (
    await connection.query
      .selectFrom(table)
      .select(['id', 'evalSet'])
      .orderBy('id')
      .execute()
  ).map((row: { evalSet: string }) => row.evalSet);

describeMigration('202611240100_rename_group_description_eval_set', {
  sources: [
    {
      packageName: 'support-rename-group-description-eval-set-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportEvalRuns')
      .values(
        (
          [
            ['run-1', 'group-description'],
            ['run-2', 'ticket-triage'],
          ] as const
        ).map(([id, evalSet]) => ({
          id,
          evalSet,
          environment: 'local',
          runs: 3,
          cases: 9,
          minPass: 80,
          passedGate: true,
          status: 'finished',
          startedAt: now,
          finishedAt: now,
          outcomes: '[]',
        })),
      )
      .execute();
    await connection.query
      .insertInto('supportEvalJobs')
      .values({
        evalSet: 'group-description',
        id: 'job-1',
        batchId: 'batch-1',
        position: 0,
        model: 'service/model',
        runs: 3,
        startedById: 'user-1',
        createdAt: now,
        done: 0,
        total: 27,
        cancelRequested: false,
        heartbeatAt: now,
      })
      .execute();
  },
  up: async ({ connection }) => {
    // The same set under its new name: one history on the page. Another set's records are left alone.
    expect(await sets(connection, 'supportEvalRuns')).toEqual([
      'group-brief',
      'ticket-triage',
    ]);
    expect(await sets(connection, 'supportEvalJobs')).toEqual(['group-brief']);
  },
  down: async ({ connection }) => {
    expect(await sets(connection, 'supportEvalRuns')).toEqual([
      'group-description',
      'ticket-triage',
    ]);
    expect(await sets(connection, 'supportEvalJobs')).toEqual([
      'group-description',
    ]);
  },
});
