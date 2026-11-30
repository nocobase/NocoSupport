import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 20, 9));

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

describeMigration('202611300400_rename_message_translation_eval_set', {
  sources: [
    {
      packageName: 'support-rename-message-translation-eval-set-test',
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
            ['run-1', 'message-translation'],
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
        evalSet: 'message-translation',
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
      'translation',
      'ticket-triage',
    ]);
    expect(await sets(connection, 'supportEvalJobs')).toEqual(['translation']);
  },
  down: async ({ connection }) => {
    expect(await sets(connection, 'supportEvalRuns')).toEqual([
      'message-translation',
      'ticket-triage',
    ]);
    expect(await sets(connection, 'supportEvalJobs')).toEqual([
      'message-translation',
    ]);
  },
});
