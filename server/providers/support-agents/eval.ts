// Judges what triage answered against what a person says is right. It compares the end result, not the words, and a case
// passes only if every one of its attempts does: an agent that is right two times in three is not yet reliable.

import type { TriageResult } from './triage.js';

export interface TriageExpectation {
  /** Any of these is right: reasonable people differ by one level, and a case should not punish that. */
  readonly priority: readonly string[];
  /** Must be proposed. */
  readonly tags: readonly string[];
  /** May be proposed; anything else is wrong. */
  readonly allowedTags: readonly string[];
}

export interface TriageCase {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly messages?: readonly string[];
  readonly expect: TriageExpectation;
}

export interface TriageEvalSet {
  readonly tags: readonly {
    readonly id: string;
    readonly name: string;
    readonly description: string;
  }[];
  readonly cases: readonly TriageCase[];
}

/** What is wrong with an answer; empty when it is right. */
export function judgeTriage(
  result: TriageResult,
  expect: TriageExpectation,
): string[] {
  const problems: string[] = [];
  if (!expect.priority.includes(result.priority))
    problems.push(`priority ${result.priority}`);
  for (const tag of expect.tags)
    if (!result.tagIds.includes(tag)) problems.push(`missing tag ${tag}`);
  const allowed = new Set([...expect.tags, ...expect.allowedTags]);
  for (const tag of result.tagIds)
    if (!allowed.has(tag)) problems.push(`extra tag ${tag}`);
  return problems;
}

export interface CaseOutcome {
  readonly id: string;
  /** How many attempts were right, of how many. */
  readonly passed: number;
  readonly runs: number;
  readonly problems: readonly string[];
}

export interface EvalReport {
  readonly runs: number;
  readonly cases: number;
  /** Cases right on every attempt, over all cases: this is what the gate reads. */
  readonly passAll: number;
  /** Attempts right, over all attempts. */
  readonly passOnce: number;
  readonly outcomes: readonly CaseOutcome[];
}

export function reportOf(
  outcomes: readonly CaseOutcome[],
  runs: number,
): EvalReport {
  const attempts = outcomes.length * runs;
  return {
    runs,
    cases: outcomes.length,
    passAll: outcomes.length
      ? outcomes.filter((outcome) => outcome.passed === runs).length /
        outcomes.length
      : 0,
    passOnce: attempts
      ? outcomes.reduce((sum, outcome) => sum + outcome.passed, 0) / attempts
      : 0,
    outcomes,
  };
}
