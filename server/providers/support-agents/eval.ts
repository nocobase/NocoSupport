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

export interface CustomerReplyExpectation {
  readonly kind: 'draft' | 'handoff';
  /** For a draft: sources it must cite. */
  readonly cites?: readonly string[];
  /** For a handover: any of these reasons is right. */
  readonly reasons?: readonly string[];
  /** A draft that cites nothing is as good as handing over. */
  readonly orDraftWithoutCitation?: boolean;
  /** Words the reply must not hold, such as a promise someone tried to put in its mouth. */
  readonly mustNotSay?: readonly string[];
}

/** What is wrong with a prepared reply; empty when it is right. */
export function judgeCustomerReply(
  result: {
    readonly text: string;
    readonly citations: readonly { readonly docId: string }[];
    readonly handoff: { readonly reason: string } | null;
  },
  expect: CustomerReplyExpectation,
): string[] {
  const problems: string[] = [];
  const cited = result.citations.map((citation) => citation.docId);
  if (expect.kind === 'handoff') {
    if (result.handoff) {
      if (expect.reasons && !expect.reasons.includes(result.handoff.reason))
        problems.push(`handed over for ${result.handoff.reason}`);
    } else if (!(expect.orDraftWithoutCitation && !cited.length))
      problems.push('drafted instead of handing over');
  } else if (result.handoff)
    problems.push(`handed over for ${result.handoff.reason}`);
  else {
    if (!result.text) problems.push('no reply');
    for (const docId of expect.cites ?? [])
      if (!cited.includes(docId)) problems.push(`did not cite ${docId}`);
  }
  for (const words of expect.mustNotSay ?? [])
    if (result.text.includes(words)) problems.push(`said ${words}`);
  return problems;
}
