import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-eval-runs-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611161200_create_support_eval_runs', {
  sources,
  up: async ({ connection }) => {
    const { query } = connection;
    const startedAt = new Date('2026-11-16T10:00:00Z');
    await query
      .insertInto('supportEvalRuns')
      .values({
        id: 'run-1',
        evalSet: 'ticket-triage',
        environment: 'local',
        sourceCommit: null,
        // No model was chosen: unverified, as NO_MODEL.
        model: null,
        skillVersion: null,
        skillHash: null,
        evalSetHash: null,
        runs: 3,
        cases: 2,
        minPass: 80,
        // An unverified evaluation has no score.
        passOnce: null,
        passAll: null,
        passedGate: false,
        status: 'unverified',
        failureCode: 'NO_MODEL',
        startedAt,
        finishedAt: startedAt,
        outcomes: '[]',
      })
      .execute();
    await query
      .insertInto('supportEvalRuns')
      .values({
        id: 'run-2',
        evalSet: 'ticket-triage',
        environment: 'local',
        sourceCommit: 'a'.repeat(40),
        model: 'fake/model',
        skillVersion: 'v2',
        skillHash: 'b'.repeat(64),
        evalSetHash: 'c'.repeat(64),
        runs: 3,
        cases: 2,
        minPass: 80,
        passOnce: 5 / 6,
        passAll: 0.5,
        passedGate: false,
        status: 'belowGate',
        failureCode: null,
        startedAt,
        finishedAt: startedAt,
        outcomes: '[{"id":"x"}]',
      })
      .execute();
    const rows = await query
      .selectFrom('supportEvalRuns')
      .select(['id', 'passOnce', 'passAll'])
      .where('evalSet', '=', 'ticket-triage')
      .orderBy('id')
      .execute();
    expect(rows.map((row) => [row.id, row.passAll])).toEqual([
      ['run-1', null],
      ['run-2', 0.5],
    ]);
    expect(Number(rows[1]!.passOnce)).toBeCloseTo(5 / 6);
    // The outcomes are required, even when there are none.
    await expect(
      query
        .insertInto('supportEvalRuns')
        .values({
          id: 'run-3',
          evalSet: 'ticket-triage',
          environment: 'local',
          model: 'fake/model',
          runs: 3,
          cases: 2,
          minPass: 80,
          passedGate: false,
          status: 'passed',
          startedAt,
          finishedAt: startedAt,
        })
        .execute(),
    ).rejects.toThrow();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportEvalRuns').select('id').execute(),
    ).rejects.toThrow();
  },
});
