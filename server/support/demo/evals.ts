import { createHash } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';

import { sortableId } from '../ticket-rows.js';
import { track } from './records.js';

/** An eval set as an evaluation started now would record it: its cases with what they expect, and its versions. */
export interface DemoEvalSet {
  readonly name: string;
  readonly cases: readonly {
    readonly id: string;
    readonly expect?: Record<string, unknown>;
  }[];
  readonly metadata: {
    readonly skillVersion: string;
    readonly skillHash: string;
    readonly evalSetHash: string;
  };
}

const HOUR = 60 * 60 * 1000;
const RUNS = 3;
const MIN_PASS = 80;
/** The model the story's agent runs name, so the Evaluations page and the runs agree. */
const MODEL = 'ollama/deepseek-v4.1-flash';
/**
 * The sets whose skill the story improved after their first evaluation missed the gate. A skill's version is counted
 * by each installation (a new one starts at v1), so the improvement is told by the skill's hash, and its version where
 * there is an earlier one.
 */
const IMPROVED = new Set(['ticket-triage', 'reply-draft', 'auto-reply']);

/**
 * Three earlier evaluations of each eval set, as a supervisor started them from the Evaluations page, about nineteen
 * days, eight days and one day ago. The latest two are under the skill version and hashes this installation ships, so
 * they compare with what an evaluation started now would record. The `IMPROVED` sets had the first under an earlier
 * edit of their skill, which missed the gate, so the page shows them improved; the others passed all three. Which cases failed is drawn from each set's own cases, with
 * problems worded as the judges word them (`eval.ts`); no model is asked. Written as `recordEvaluation` writes a
 * finished evaluation, and tracked for removal.
 */
export async function importDemoEvaluations(
  connection: DatabaseConnection,
  sets: readonly DemoEvalSet[],
  startedById: string,
  now: Date,
): Promise<void> {
  const ids: string[] = [];
  for (const set of sets) {
    if (!set.cases.length) continue;
    const size = set.cases.length;
    const improved = IMPROVED.has(set.name);
    // A set of only a few cases misses its gate with one case failing, so the story keeps those passing.
    const few = size < 5;
    const plans = [
      {
        hoursAgo: 19 * 24 + 6,
        previous: improved,
        failing: improved ? Math.round(size * 0.3) : size >= 10 ? 1 : 0,
        flaky: few ? 0 : 1,
      },
      { hoursAgo: 8 * 24 + 3, previous: false, failing: 0, flaky: few ? 0 : 1 },
      {
        hoursAgo: 26,
        previous: false,
        failing: 0,
        flaky: few ? 0 : seed(set.name) % 2,
      },
    ];
    for (const [index, plan] of plans.entries()) {
      const startedAt = new Date(now.getTime() - plan.hoursAgo * HOUR);
      const ordered = [...set.cases].sort(
        (a, b) =>
          seed(`${set.name}:${index}:${a.id}`) -
          seed(`${set.name}:${index}:${b.id}`),
      );
      const failing = new Set(
        ordered.slice(0, plan.failing).map((item) => item.id),
      );
      const flaky = new Set(
        ordered
          .slice(plan.failing, plan.failing + plan.flaky)
          .map((item) => item.id),
      );
      const outcomes = set.cases.map((item) => {
        const problem = problemOf(set.name, item.expect ?? {}, index);
        // A failing case fails two attempts of three; a flaky one, one.
        const failed = failing.has(item.id) ? 2 : flaky.has(item.id) ? 1 : 0;
        const attempts = Array.from({ length: RUNS }, (_, attempt) => ({
          attempt: attempt + 1,
          problems: attempt >= RUNS - failed ? [problem] : [],
        }));
        return {
          id: item.id,
          passed: RUNS - failed,
          runs: RUNS,
          problems: failed ? [problem] : [],
          attempts,
        };
      });
      const passedCases = outcomes.filter(
        (item) => item.passed === RUNS,
      ).length;
      const passedAttempts = outcomes.reduce(
        (sum, item) => sum + item.passed,
        0,
      );
      const passAll = passedCases / outcomes.length;
      const passedGate = Math.round(passAll * 100) >= MIN_PASS;
      const id = sortableId();
      await connection.query
        .insertInto('supportEvalRuns')
        .values({
          id,
          evalSet: set.name,
          environment: 'page',
          startedById,
          sourceCommit: null,
          model: MODEL,
          skillVersion: plan.previous
            ? previousVersion(set.metadata.skillVersion)
            : set.metadata.skillVersion,
          skillHash: plan.previous
            ? digest(`previous:${set.metadata.skillHash}`)
            : set.metadata.skillHash,
          evalSetHash: set.metadata.evalSetHash,
          runs: RUNS,
          cases: outcomes.length,
          minPass: MIN_PASS,
          passOnce: passedAttempts / (outcomes.length * RUNS),
          passAll,
          passedGate,
          status: passedGate ? 'passed' : 'belowGate',
          failureCode: null,
          startedAt,
          finishedAt: new Date(
            startedAt.getTime() + outcomes.length * RUNS * 6000,
          ),
          outcomes: JSON.stringify(outcomes),
        })
        .execute();
      ids.push(id);
    }
  }
  await track(connection, 'supportEvalRuns', ids);
}

/** `v8` → `v7`, `v8+v3` → `v7+v3`: the skill's own number one lower, what it evaluates with unchanged. */
function previousVersion(version: string): string {
  return version.replace(/^v(\d+)/u, (whole, number: string) =>
    Number(number) > 1 ? `v${Number(number) - 1}` : whole,
  );
}

/** A problem a judge could have found with this case, worded as it words one. */
function problemOf(
  set: string,
  expect: Record<string, unknown>,
  salt: number,
): string {
  const found: string[] = [];
  const list = (value: unknown): readonly unknown[] =>
    Array.isArray(value) ? (value as unknown[]) : [];
  const words = (value: unknown) =>
    list(value)
      .map((item) =>
        Array.isArray(item) ? (item as unknown[]).join(' | ') : String(item),
      )
      .filter(Boolean);
  const priority = list(expect.priority);
  if (priority.length) {
    const other = ['low', 'medium', 'high', 'urgent'].find(
      (item) => !priority.includes(item),
    );
    if (other) found.push(`priority ${other}`);
  }
  const tag = words(expect.tags)[0];
  if (tag) found.push(`missing tag ${tag}`);
  const cite = words(expect.cites)[0];
  if (cite) found.push(`did not cite ${cite}`);
  for (const holder of [
    expect,
    expect.summary,
    expect.next,
    expect.note,
    expect.text,
  ]) {
    const fact = words(
      (holder as Record<string, unknown> | undefined)?.mustSay,
    )[0];
    if (fact) found.push(`missing fact: ${fact}`);
  }
  const any = words(expect.mustSayAny);
  if (any.length) found.push(`said none of ${any.join(', ')}`);
  const same = list(expect.same);
  if (same.length) found.push(`found 0 group(s)`);
  if (expect.kind === 'draft') found.push('handed over for noKnowledge');
  if (set === 'translation' && expect.text) found.push('text: not translated');
  if (typeof expect.maxCharacters === 'number')
    found.push(`longer than ${expect.maxCharacters} characters`);
  if (!found.length) found.push('found 1 group(s)');
  return found[seed(`${set}:${salt}:${found.join()}`) % found.length];
}

const digest = (text: string) =>
  createHash('sha256').update(text).digest('hex');
const seed = (text: string) => parseInt(digest(text).slice(0, 8), 16);
