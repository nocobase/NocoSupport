// Evaluations started from the Evaluations page. They run in the background of the process that took the request,
// through the same `evaluateSet` as the commands, and are recorded like them, with environment `page` and who started
// them. What is queued or running is a `supportEvalJobs` row, one per eval set at most, so the same set never runs
// twice at once in any process, and its progress and cancellation work whichever process is asked. See
// `.agents/rules/agent-runs.md`.

import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { randomUUID } from 'node:crypto';

import {
  aggregateInstant,
  sortableId,
  toDate,
} from '../../support/ticket-rows.js';
import { DEFAULT_MIN_PASS, EVAL_UNVERIFIED_CODES } from './eval-record.js';
import {
  EVAL_ROOT_DIR,
  EVAL_SETS,
  evalSetNamed,
  evaluateSet,
} from './eval-sets.js';

/** A batch none of whose rows moved for this long was interrupted: its process stopped. It may be started again. */
export const EVAL_JOB_STALE_MS = 15 * 60_000;

/** What a page evaluation is recorded under, as `local` is the commands' default. */
export const PAGE_ENVIRONMENT = 'page';

export const EVAL_JOB_STATES = [
  'queued',
  'running',
  'cancelling',
  'interrupted',
] as const;
export type EvalJobState = (typeof EVAL_JOB_STATES)[number];

export interface EvalJob {
  readonly evalSet: string;
  readonly id: string;
  readonly batchId: string;
  readonly model: string;
  readonly runs: number;
  readonly startedById: string;
  readonly createdAt: string;
  readonly startedAt: string | null;
  /** Model calls made so far, of `total` (cases × runs). */
  readonly done: number;
  readonly total: number;
  readonly state: EvalJobState;
}

/** Thrown before anything is queued when one of the sets asked for is already queued or running. */
export class EvalSetRunning extends Error {
  override readonly name = 'EvalSetRunning';
  constructor(readonly sets: readonly string[]) {
    super('An evaluation of this set is already queued or running.');
  }
}

/** Thrown out of an evaluation that was cancelled, between two attempts. Not a result: nothing is recorded. */
class EvalCancelled extends Error {
  override readonly name = 'EvalCancelled';
  readonly code = 'EVAL_CANCELLED';
}

interface Logger {
  warn(details: Record<string, unknown>, message: string): void;
}

type Row = Record<string, unknown>;

export class EvalJobs {
  constructor(
    private readonly database: DatabaseManager,
    private readonly agents: () => Agents,
    private readonly logger: Logger,
    private readonly rootDir: string = EVAL_ROOT_DIR,
  ) {}

  private root(): DatabaseConnection {
    return this.database.connection();
  }

  /** What is queued and running, in the order it was started; a batch that stopped moving reads as interrupted. */
  async list(): Promise<EvalJob[]> {
    const rows = await this.root()
      .query.selectFrom('supportEvalJobs')
      .selectAll()
      .orderBy('createdAt')
      .orderBy('position')
      .execute();
    const beats = new Map<string, number>();
    for (const row of rows) {
      const beat = toDate(row.heartbeatAt)!.getTime();
      const batch = String(row.batchId);
      beats.set(batch, Math.max(beats.get(batch) ?? 0, beat));
    }
    const stale = Date.now() - EVAL_JOB_STALE_MS;
    return rows.map((row) => ({
      evalSet: String(row.evalSet),
      id: String(row.id),
      batchId: String(row.batchId),
      model: String(row.model),
      runs: Number(row.runs),
      startedById: String(row.startedById),
      createdAt: toDate(row.createdAt)!.toISOString(),
      startedAt: row.startedAt ? toDate(row.startedAt)!.toISOString() : null,
      done: Number(row.done),
      total: Number(row.total),
      state:
        beats.get(String(row.batchId))! < stale
          ? 'interrupted'
          : row.cancelRequested
            ? 'cancelling'
            : row.startedAt
              ? 'running'
              : 'queued',
    }));
  }

  /**
   * Queues the sets, in the page's order, and starts running them one after another in the background: in parallel
   * they would meet the model service's rate limit, which four of the sets count as wrong answers. Refused with
   * `EvalSetRunning`, queuing none, when any of them is already queued or running.
   */
  async start(input: {
    readonly sets: readonly string[];
    readonly model: string;
    readonly runs: number;
    readonly startedById: string;
  }): Promise<EvalJob[]> {
    const entries = EVAL_SETS.filter((entry) =>
      input.sets.includes(entry.name),
    );
    // Read now, so a set that cannot be read is refused before anything is queued, and the total is known.
    const totals = new Map<string, number>();
    for (const entry of entries) {
      const loaded = await entry.load(this.rootDir, this.agents(), this.root());
      totals.set(entry.name, loaded.set.cases.length * input.runs);
    }
    const now = new Date();
    const batchId = randomUUID();
    const rows = entries.map((entry, position) => ({
      evalSet: entry.name,
      id: sortableId(),
      batchId,
      position,
      model: input.model,
      runs: input.runs,
      startedById: input.startedById,
      createdAt: now,
      startedAt: null,
      done: 0,
      total: totals.get(entry.name)!,
      cancelRequested: false,
      heartbeatAt: now,
    }));
    const taken = async (connection: DatabaseConnection) =>
      (
        await connection.query
          .selectFrom('supportEvalJobs')
          .select('evalSet')
          .where('evalSet', 'in', [...input.sets])
          .execute()
      ).map((row) => String(row.evalSet));
    try {
      await this.root().transaction(async (connection) => {
        await this.clearInterrupted(connection);
        const running = await taken(connection);
        if (running.length) throw new EvalSetRunning(running);
        await connection.query
          .insertInto('supportEvalJobs')
          .values(rows)
          .execute();
      });
    } catch (error) {
      if (error instanceof EvalSetRunning) throw error;
      // Another request queued one of them at the same moment: the primary key refused this one.
      const running = await taken(this.root());
      if (running.length) throw new EvalSetRunning(running);
      throw error;
    }
    void this.runBatch(rows);
    return (await this.list()).filter((job) => job.batchId === batchId);
  }

  /**
   * Cancels a set's evaluation: one still queued, or interrupted, goes at once; a running one stops before its next
   * model call, with nothing recorded. False when the set has none, including one that has just ended: its result is
   * recorded, so it was not cancelled. A cancel and the result's record decide on the same row (`finish`), so exactly
   * one of them wins.
   */
  async cancel(evalSet: string): Promise<boolean> {
    const job = (await this.list()).find((item) => item.evalSet === evalSet);
    if (!job) return false;
    if (job.state === 'queued' || job.state === 'interrupted') {
      const removed = await this.root()
        .query.deleteFrom('supportEvalJobs')
        .where('evalSet', '=', evalSet)
        .where('id', '=', job.id)
        .execute();
      return Number(removed.deletedCount ?? 0) > 0;
    }
    const marked = await this.root()
      .query.updateTable('supportEvalJobs')
      .set({ cancelRequested: true })
      .where('evalSet', '=', evalSet)
      .where('id', '=', job.id)
      .execute();
    return Number(marked.updatedCount ?? 0) > 0;
  }

  /**
   * Ends a set's job and hands the batch's heartbeat on to the sets still queued in it, in one transaction, so a long
   * set ending never leaves the rest looking interrupted. With `uncancelled`, only a job no cancel reached ends here:
   * otherwise `EvalCancelled` is thrown and the caller's transaction (the result's record) is rolled back.
   */
  private async finish(
    connection: DatabaseConnection,
    row: Row,
    uncancelled: boolean,
  ): Promise<void> {
    let removing = connection.query
      .deleteFrom('supportEvalJobs')
      .where('evalSet', '=', String(row.evalSet))
      .where('id', '=', String(row.id));
    if (uncancelled) removing = removing.where('cancelRequested', '=', false);
    const removed = await removing.execute();
    if (uncancelled && !Number(removed.deletedCount ?? 0))
      throw new EvalCancelled();
    await connection.query
      .updateTable('supportEvalJobs')
      .set({ heartbeatAt: new Date() })
      .where('batchId', '=', String(row.batchId))
      .execute();
  }

  /** Deletes the batches whose process stopped: none of their rows moved for `EVAL_JOB_STALE_MS`. */
  private async clearInterrupted(connection: DatabaseConnection) {
    const beats = await connection.query
      .selectFrom('supportEvalJobs')
      .select((eb) => ['batchId', eb.fn.max('heartbeatAt').as('beat')])
      .groupBy('batchId')
      .execute();
    const stale = Date.now() - EVAL_JOB_STALE_MS;
    const batches = beats
      .filter(
        (row) => aggregateInstant(connection, row.beat)!.getTime() < stale,
      )
      .map((row) => String(row.batchId));
    if (batches.length)
      await connection.query
        .deleteFrom('supportEvalJobs')
        .where('batchId', 'in', batches)
        .execute();
  }

  private async runBatch(rows: readonly Row[]): Promise<void> {
    for (const row of rows) {
      const evalSet = String(row.evalSet);
      const id = String(row.id);
      try {
        const started = await this.root()
          .query.updateTable('supportEvalJobs')
          .set({ startedAt: new Date(), heartbeatAt: new Date() })
          .where('evalSet', '=', evalSet)
          .where('id', '=', id)
          .where('cancelRequested', '=', false)
          .execute();
        // Cancelled while it waited.
        if (!Number(started.updatedCount ?? 0)) continue;
        const model = String(row.model);
        const at = model.indexOf('/');
        let done = 0;
        await evaluateSet(evalSetNamed(evalSet)!, {
          rootDir: this.rootDir,
          agents: this.agents(),
          connection: this.root(),
          model: {
            modelService: model.slice(0, at),
            model: model.slice(at + 1),
          },
          runs: Number(row.runs),
          minPass: DEFAULT_MIN_PASS,
          environment: PAGE_ENVIRONMENT,
          startedById: String(row.startedById),
          id,
          // The result is recorded only if its job is still there and not cancelled, and the job ends with it.
          claim: (connection) => this.finish(connection, row, true),
          // Progress, heartbeat and cancellation in one write before every model call: no row left to move means it
          // was cancelled, or cleared as interrupted. The batch's queued sets go by this heartbeat too.
          progress: async () => {
            const moved = await this.root()
              .query.updateTable('supportEvalJobs')
              .set({ done, heartbeatAt: new Date() })
              .where('evalSet', '=', evalSet)
              .where('id', '=', id)
              .where('cancelRequested', '=', false)
              .execute();
            if (!Number(moved.updatedCount ?? 0)) throw new EvalCancelled();
            done += 1;
          },
        });
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        // Below the gate, unverified and cancelled are what evaluations come to; anything else is a failure to tell.
        if (
          code !== 'EVAL_CANCELLED' &&
          !EVAL_UNVERIFIED_CODES.includes(code as never)
        )
          this.logger.warn(
            {
              evalSet,
              reason: typeof code === 'string' ? code : 'evaluation-failed',
            },
            'support-eval-page-failed',
          );
      } finally {
        // Already gone when its result was recorded; otherwise (cancelled, or a failure that is not a result) here.
        await this.root()
          .transaction((connection) => this.finish(connection, row, false))
          .catch(() => undefined);
      }
    }
  }
}
