import { fork, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { createDatabaseManager } from '@nocobase/db';
import { sqlite } from '@nocobase/db-sqlite';
import { expect, test } from 'vitest';

import migration from '../../database/main/migrations/202611190300_create_support_api_rate_windows.js';
import type {
  RateWindowAttempt,
  RateWindowDecision,
} from '../fixtures/support-api-rate-worker.js';

function nextMessage(worker: ChildProcess, closed: Promise<unknown>) {
  return Promise.race([
    once(worker, 'message').then(([message]): unknown => message),
    closed.then(() => {
      throw new Error('Rate limit worker exited before sending its response');
    }),
  ]);
}

function startWorker(filename: string) {
  const worker = fork(
    new URL('../fixtures/support-api-rate-worker.ts', import.meta.url),
    [filename],
    { execArgv: ['--import', 'tsx'], signal: AbortSignal.timeout(15_000) },
  );
  const closed = once(worker, 'close');
  return { worker, closed, ready: nextMessage(worker, closed) };
}

test('two processes share one write quota and claim one refusal per window', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'support-api-rate-'));
  const filename = path.join(directory, 'shared.sqlite');
  const database = createDatabaseManager({
    connections: { main: sqlite({ filename }) },
  });
  try {
    const { executed } = await database
      .createMigrator({
        directory: path.resolve(
          import.meta.dirname,
          '../../database/main/migrations',
        ),
      })
      .upTo(migration.name);
    const rateMigrationOrder = [
      '202611190200_add_github_agent_repos',
      '202611190200_create_support_eval_jobs',
      migration.name,
    ];
    expect(
      executed.filter((name) => rateMigrationOrder.includes(name)),
    ).toEqual(rateMigrationOrder);

    const attempt: RateWindowAttempt = {
      scope: 'shared-api-access',
      limit: 10,
      now: 1_800_000_000_005,
    };
    const workers = [startWorker(filename), startWorker(filename)];
    try {
      // Release both processes after each opens its own connection to the shared file.
      expect(await Promise.all(workers.map(({ ready }) => ready))).toEqual([
        'ready',
        'ready',
      ]);
      const batches = await Promise.all(
        workers.map(async ({ worker, closed }) => {
          const response = nextMessage(worker, closed);
          worker.send(attempt);
          const decisions = (await response) as RateWindowDecision[];
          expect(decisions).toHaveLength(attempt.limit);
          expect(await closed).toEqual([0, null]);
          return decisions;
        }),
      );
      const decisions = batches.flat();
      const refused = decisions.filter((decision) => !decision.allowed);
      expect(decisions.filter((decision) => decision.allowed)).toHaveLength(
        attempt.limit,
      );
      expect(refused).toHaveLength(attempt.limit);
      expect(refused.filter((decision) => decision.firstRefusal)).toHaveLength(
        1,
      );
      expect(refused.map((decision) => decision.retryAfter)).toEqual(
        Array(attempt.limit).fill(60),
      );
      expect(
        await database
          .query()
          .selectFrom('supportApiRateWindows')
          .selectAll()
          .execute(),
      ).toMatchObject([
        {
          id: `${attempt.scope}:write:1800000000000`,
          count: attempt.limit,
          noted: true,
        },
      ]);
    } finally {
      for (const { worker } of workers) worker.kill();
      await Promise.allSettled(workers.map(({ closed }) => closed));
    }
  } finally {
    await database.destroy();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);
