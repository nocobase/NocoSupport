import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-eval-jobs-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const job = (evalSet: string, id: string) => ({
  evalSet,
  id,
  batchId: 'batch-1',
  position: 0,
  model: 'fake/model',
  runs: 3,
  startedById: 'user-1',
  createdAt: new Date('2026-11-19T10:00:00Z'),
  // Still waiting for the sets before it.
  startedAt: null,
  done: 0,
  total: 21,
  cancelRequested: false,
  heartbeatAt: new Date('2026-11-19T10:00:00Z'),
});

describeMigration('202611190200_create_support_eval_jobs', {
  sources,
  up: async ({ connection }) => {
    const { query } = connection;
    const startedAt = new Date('2026-11-19T10:00:00Z');
    // Applied again after the rollback, which keeps the evaluations.
    await query
      .deleteFrom('supportEvalRuns')
      .where('id', '=', 'run-1')
      .execute();
    await query
      .insertInto('supportEvalRuns')
      .values({
        id: 'run-1',
        evalSet: 'reply-review',
        environment: 'page',
        sourceCommit: null,
        model: 'fake/model',
        skillVersion: 'v1',
        skillHash: 'a'.repeat(64),
        evalSetHash: 'b'.repeat(64),
        runs: 3,
        cases: 7,
        minPass: 80,
        passOnce: 1,
        passAll: 1,
        passedGate: true,
        status: 'passed',
        failureCode: null,
        startedAt,
        finishedAt: startedAt,
        outcomes: '[]',
        startedById: 'user-1',
      })
      .execute();
    const [run] = await query
      .selectFrom('supportEvalRuns')
      .select(['startedById'])
      .execute();
    expect(run!.startedById).toBe('user-1');

    await query
      .insertInto('supportEvalJobs')
      .values(job('reply-review', 'job-1'))
      .execute();
    // One evaluation of a set at a time: the set is the key.
    await expect(
      query
        .insertInto('supportEvalJobs')
        .values(job('reply-review', 'job-2'))
        .execute(),
    ).rejects.toThrow();
    await query
      .insertInto('supportEvalJobs')
      .values(job('ticket-triage', 'job-3'))
      .execute();
    const rows = await query
      .selectFrom('supportEvalJobs')
      .select(['evalSet', 'startedAt', 'cancelRequested'])
      .where('batchId', '=', 'batch-1')
      .orderBy('evalSet')
      .execute();
    expect(rows.map((row) => [row.evalSet, row.startedAt])).toEqual([
      ['reply-review', null],
      ['ticket-triage', null],
    ]);
    expect(Boolean(rows[0]!.cancelRequested)).toBe(false);
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportEvalJobs')
        .select('evalSet')
        .execute(),
    ).rejects.toThrow();
    // The evaluations themselves stay, without who started them.
    await expect(
      connection.query
        .selectFrom('supportEvalRuns')
        .select('startedById')
        .execute(),
    ).rejects.toThrow();
    expect(
      await connection.query
        .selectFrom('supportEvalRuns')
        .select('id')
        .execute(),
    ).toEqual([{ id: 'run-1' }]);
  },
});
