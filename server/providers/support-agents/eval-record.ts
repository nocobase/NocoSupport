import type { DatabaseConnection } from '@nocobase/db';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { sortableId } from '../../support/ticket-rows.js';

/** What an evaluation came to: its gate met, its gate missed, or no quality result because the model was unavailable. */
export const EVAL_RUN_STATUSES = ['passed', 'belowGate', 'unverified'] as const;
export type EvalRunStatus = (typeof EVAL_RUN_STATUSES)[number];

/** The gate every eval command applies unless `--min-pass` says otherwise. */
export const DEFAULT_MIN_PASS = 80;

export interface EvalAttempt {
  readonly attempt: number;
  readonly problems: readonly string[];
  /** Set on the attempts an unverified evaluation never ran. */
  readonly notRun?: true;
}

export interface EvalCaseOutcome {
  readonly id: string;
  passed: number;
  readonly runs: number;
  problems: string[];
  readonly attempts: EvalAttempt[];
}

/**
 * What an evaluation has done so far, filled in as it goes. When the model becomes unavailable halfway, the run
 * throws, and this is what is left of it: the cases and attempts it did run keep their results.
 */
export interface EvalProgress {
  metadata?: {
    readonly skillVersion: string;
    readonly skillHash: string;
    readonly evalSetHash: string;
  };
  caseIds?: readonly string[];
  readonly outcomes: EvalCaseOutcome[];
}

/** Starts a case's outcome in `progress`; the caller records each attempt with `addAttempt`. */
export function startCase(
  progress: EvalProgress,
  id: string,
  runs: number,
): EvalCaseOutcome {
  const outcome: EvalCaseOutcome = {
    id,
    passed: 0,
    runs,
    problems: [],
    attempts: [],
  };
  progress.outcomes.push(outcome);
  return outcome;
}

export function addAttempt(outcome: EvalCaseOutcome, problems: string[]) {
  outcome.attempts.push({ attempt: outcome.attempts.length + 1, problems });
  if (problems.length)
    outcome.problems = [...new Set([...outcome.problems, ...problems])];
  else outcome.passed += 1;
}

interface CompletedReport {
  readonly runs: number;
  readonly cases: number;
  readonly passAll: number;
  readonly passOnce: number;
  readonly skillVersion: string;
  readonly skillHash: string;
  readonly evalSetHash: string;
  readonly outcomes: readonly {
    readonly id: string;
    readonly passed: number;
    readonly runs: number;
    readonly problems: readonly string[];
    readonly attempts: readonly EvalAttempt[];
  }[];
}

export interface RecordOptions {
  /** The eval set's file name without `.json`, such as `ticket-triage`. */
  readonly evalSet: string;
  /** Where it ran: `local` by default, `startup:<id>` for a test installation's startup evaluation. */
  readonly environment: string;
  readonly sourceCommit: string | null;
  /** As `service/model`. */
  readonly model: string;
  readonly runs: number;
  readonly minPass: number;
}

const percentOf = (rate: number) => Math.round(rate * 100);

/**
 * Runs one evaluation and writes what it came to into `supportEvalRuns`, whatever that is: passed, below its gate, or
 * unverified (`EVAL_MODEL_UNAVAILABLE`, which is thrown again after it is written). Any other failure, such as an
 * invalid eval set, is not an evaluation result and is thrown without a record.
 */
export async function recordEvaluation<R extends CompletedReport>(
  connection: DatabaseConnection,
  options: RecordOptions,
  run: (progress: EvalProgress) => Promise<R>,
): Promise<{ report: R; passedGate: boolean }> {
  const startedAt = new Date();
  const progress: EvalProgress = { outcomes: [] };
  const base = {
    id: sortableId(),
    evalSet: options.evalSet,
    environment: options.environment,
    sourceCommit: options.sourceCommit,
    model: options.model,
    runs: options.runs,
    minPass: options.minPass,
    startedAt,
  };
  let report: R;
  try {
    report = await run(progress);
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code !== 'EVAL_MODEL_UNAVAILABLE')
      throw error;
    const ran = new Map(progress.outcomes.map((item) => [item.id, item]));
    const ids = progress.caseIds ?? [...ran.keys()];
    const outcomes = ids.map((id) => {
      const outcome = ran.get(id);
      const attempts = [...(outcome?.attempts ?? [])];
      while (attempts.length < options.runs)
        attempts.push({
          attempt: attempts.length + 1,
          problems: [],
          notRun: true,
        });
      return {
        id,
        passed: outcome?.passed ?? 0,
        runs: options.runs,
        problems: outcome?.problems ?? [],
        attempts,
      };
    });
    await connection.query
      .insertInto('supportEvalRuns')
      .values({
        ...base,
        skillVersion: progress.metadata?.skillVersion ?? null,
        skillHash: progress.metadata?.skillHash ?? null,
        evalSetHash: progress.metadata?.evalSetHash ?? null,
        cases: ids.length,
        passOnce: null,
        passAll: null,
        passedGate: false,
        status: 'unverified',
        failureCode: 'EVAL_MODEL_UNAVAILABLE',
        finishedAt: new Date(),
        outcomes: JSON.stringify(outcomes),
      })
      .execute();
    throw error;
  }
  const passedGate = percentOf(report.passAll) >= options.minPass;
  await connection.query
    .insertInto('supportEvalRuns')
    .values({
      ...base,
      skillVersion: report.skillVersion,
      skillHash: report.skillHash,
      evalSetHash: report.evalSetHash,
      cases: report.cases,
      passOnce: report.passOnce,
      passAll: report.passAll,
      passedGate,
      status: passedGate ? 'passed' : 'belowGate',
      failureCode: null,
      finishedAt: new Date(),
      outcomes: JSON.stringify(
        report.outcomes.map(({ id, passed, runs, problems, attempts }) => ({
          id,
          passed,
          runs,
          problems,
          attempts,
        })),
      ),
    })
    .execute();
  return { report, passedGate };
}

/** The checkout's commit, when the evaluation runs from one; null in an installation without git. */
export async function sourceCommitOf(rootDir: string): Promise<string | null> {
  try {
    const { stdout } = await promisify(execFile)('git', ['rev-parse', 'HEAD'], {
      cwd: rootDir,
      timeout: 5000,
    });
    const commit = stdout.trim();
    return /^[a-f0-9]{40,64}$/u.test(commit) ? commit : null;
  } catch {
    return null;
  }
}

/** `ticket-triage.json` → `ticket-triage`. */
export const evalSetOf = (file: string) => file.replace(/\.json$/u, '');
