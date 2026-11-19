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
  /** As `service/model`; null when none is chosen, which leaves the evaluation unverified (`NO_MODEL`). */
  readonly model: string | null;
  readonly runs: number;
  readonly minPass: number;
  /** Who started it from the Evaluations page; absent for the command line and the startup evaluation. */
  readonly startedById?: string | null;
  /** The record's id; a page evaluation's is its job's, so the page can find the result. A new one by default. */
  readonly id?: string;
  /**
   * Runs in one transaction with the record's write, just before it; throwing writes nothing. A page evaluation claims
   * its job here, so a cancel and the result cannot both win.
   */
  readonly claim?: (connection: DatabaseConnection) => Promise<void>;
}

const percentOf = (rate: number) => Math.round(rate * 100);

/**
 * The failures that leave an evaluation unverified rather than failed: no model is chosen (`NO_MODEL`), or the chosen
 * one cannot be used (`EVAL_MODEL_UNAVAILABLE`). Either way it says nothing about the skill's quality.
 */
export const EVAL_UNVERIFIED_CODES = [
  'NO_MODEL',
  'EVAL_MODEL_UNAVAILABLE',
] as const;

/**
 * Runs one evaluation and writes what it came to into `supportEvalRuns`, whatever that is: passed, below its gate, or
 * unverified (`EVAL_UNVERIFIED_CODES`, thrown again after it is written). Any other failure, such as an invalid eval
 * set, is not an evaluation result and is thrown without a record.
 */
export async function recordEvaluation<R extends CompletedReport>(
  connection: DatabaseConnection,
  options: RecordOptions,
  run: (progress: EvalProgress) => Promise<R>,
): Promise<{ report: R; passedGate: boolean }> {
  const startedAt = new Date();
  const progress: EvalProgress = { outcomes: [] };
  const base = {
    id: options.id ?? sortableId(),
    evalSet: options.evalSet,
    environment: options.environment,
    startedById: options.startedById ?? null,
    sourceCommit: options.sourceCommit,
    model: options.model,
    runs: options.runs,
    minPass: options.minPass,
    startedAt,
  };
  const write = async (values: Record<string, unknown>) => {
    const insert = (target: DatabaseConnection) =>
      target.query
        .insertInto('supportEvalRuns')
        .values({ ...base, ...values })
        .execute();
    const { claim } = options;
    if (!claim) return void (await insert(connection));
    await connection.transaction(async (transaction) => {
      await claim(transaction);
      await insert(transaction);
    });
  };
  let report: R;
  try {
    report = await run(progress);
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    if (!EVAL_UNVERIFIED_CODES.includes(code as never)) throw error;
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
    await write({
      skillVersion: progress.metadata?.skillVersion ?? null,
      skillHash: progress.metadata?.skillHash ?? null,
      evalSetHash: progress.metadata?.evalSetHash ?? null,
      cases: ids.length,
      passOnce: null,
      passAll: null,
      passedGate: false,
      status: 'unverified',
      failureCode: code,
      finishedAt: new Date(),
      outcomes: JSON.stringify(outcomes),
    });
    throw error;
  }
  const passedGate = percentOf(report.passAll) >= options.minPass;
  await write({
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
  });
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

/** What one evaluation of a set must share with the one before for their rates to compare directly. */
export const EVAL_IDENTITY = [
  'model',
  'skillVersion',
  'skillHash',
  'evalSetHash',
] as const;

export type EvalCaseState = 'passed' | 'failed' | 'notRun';

/** Passed only when every attempt ran and none had a problem; failed when one that ran had any. */
export function caseStateOf(outcome: {
  readonly attempts: readonly EvalAttempt[];
}): EvalCaseState {
  if (outcome.attempts.some((item) => !item.notRun && item.problems.length))
    return 'failed';
  if (outcome.attempts.length && outcome.attempts.every((item) => !item.notRun))
    return 'passed';
  return 'notRun';
}

interface Comparable {
  readonly model: string | null;
  readonly skillVersion: string | null;
  readonly skillHash: string | null;
  readonly evalSetHash: string | null;
  readonly passAll: number | null;
  readonly passOnce: number | null;
  readonly outcomes: readonly {
    readonly id: string;
    readonly attempts: readonly EvalAttempt[];
  }[];
}

/**
 * An evaluation against the one before it of the same set: the change in both rates (null when either has no score),
 * the cases that passed before and fail now, those that failed before and pass now, and what differs that keeps the
 * two from being compared directly.
 */
export function compareEvalRuns(current: Comparable, previous: Comparable) {
  const differences = EVAL_IDENTITY.filter(
    (field) => current[field] !== previous[field],
  );
  const before = new Map(
    previous.outcomes.map((item) => [item.id, caseStateOf(item)]),
  );
  const newlyFailing: string[] = [];
  const fixed: string[] = [];
  for (const outcome of current.outcomes) {
    const was = before.get(outcome.id);
    const now = caseStateOf(outcome);
    if (was === 'passed' && now === 'failed') newlyFailing.push(outcome.id);
    if (was === 'failed' && now === 'passed') fixed.push(outcome.id);
  }
  const change = (field: 'passAll' | 'passOnce') =>
    current[field] === null || previous[field] === null
      ? null
      : current[field] - previous[field];
  return {
    comparable: differences.length === 0,
    differences,
    passAllChange: change('passAll'),
    passOnceChange: change('passOnce'),
    newlyFailing,
    fixed,
  };
}
