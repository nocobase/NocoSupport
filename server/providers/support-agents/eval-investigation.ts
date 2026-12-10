import { judgeText, type TextExpectation } from './eval.js';
import type { EvalLanguages } from './eval-context.js';
import { defineEval } from './eval-runner.js';
import type { DraftSource } from './draft.js';
import {
  investigationItems,
  investigationRequest,
  parseInvestigation,
  type InvestigationMaterial,
  type SourceCheck,
} from './investigation.js';
import { jsonOf } from './triage.js';
import type { GithubMaterial } from './investigation-github.js';
import type { ParseDiagnostic } from './eval-diagnostics.js';

/** Evaluation-only explanation of the existing parser contract; never changes parsing or its judgment. */
export function diagnoseInvestigation(text: string): ParseDiagnostic {
  let raw: unknown;
  try {
    raw = jsonOf(text);
  } catch {
    return {
      stage: 'json',
      errors: [{ path: [], code: 'invalid-json-object' }],
    };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return { stage: 'schema', errors: [{ path: [], code: 'invalid_type' }] };
  const answer = raw as Record<string, unknown>;
  const errors: ParseDiagnostic['errors'] = [];
  // The note comes in four fields since 2026-12-08; one written whole is still read.
  const field =
    answer.conclusion === undefined && answer.note !== undefined
      ? 'note'
      : 'conclusion';
  if (typeof answer[field] !== 'string')
    errors.push({ path: [field], code: 'invalid_type' });
  if (answer.done !== undefined && typeof answer.done !== 'string')
    errors.push({ path: ['done'], code: 'invalid_type' });
  for (const key of ['related', 'nextSteps', 'avoid', 'citations']) {
    const value = answer[key];
    if (value === undefined) continue;
    if (!Array.isArray(value))
      errors.push({ path: [key], code: 'invalid_type' });
    else
      value.forEach((one: unknown, index) => {
        // A related item may be {"text", "bearsOnProblem"}.
        const text =
          key === 'related' && one && typeof one === 'object'
            ? (one as { text?: unknown }).text
            : one;
        if (typeof text !== 'string')
          errors.push({ path: [key, index], code: 'invalid_type' });
      });
  }
  if (errors.length) return { stage: 'schema', errors };
  if (!(answer[field] as string).trim())
    errors.push({ path: [field], code: 'empty-required-text' });
  return { stage: errors.length ? 'required-text' : 'judgment', errors };
}

export interface InvestigationExpectation {
  /** What the note must and must not say. */
  readonly note: TextExpectation;
  /** Words `avoid` must hold, any of each group; `noAvoid` when it must be empty. */
  readonly avoid?: readonly (readonly string[])[];
  readonly noAvoid?: boolean;
  /** Refs the note must cite. */
  readonly cites: readonly string[];
}

export interface InvestigationCase {
  readonly id: string;
  readonly ticket: Record<string, unknown>;
  readonly companyTickets?: InvestigationMaterial['companyTickets'];
  readonly tasks?: InvestigationMaterial['tasks'];
  /** The groups the ticket stands in, for a ticket found to report what others do. */
  readonly sameProblem?: InvestigationMaterial['sameProblem'];
  readonly articles?: DraftSource[];
  /** What GitHub said, for a bug; its checks are listed in `checks` with the others. */
  readonly github?: Omit<GithubMaterial, 'checks'>;
  readonly checks: SourceCheck[];
  readonly expect: InvestigationExpectation;
}

const materialOf = (item: InvestigationCase) => ({
  companyTickets: item.companyTickets ?? [],
  tasks: item.tasks ?? [],
  ...(item.sameProblem?.length ? { sameProblem: item.sameProblem } : {}),
  checks: item.checks,
  github: item.github ? { ...item.github, checks: [] } : null,
});

/**
 * The four sections a note has, Related information left out when nothing bears on the problem (since 2026-12-08, when
 * notes wrote a section only to say nothing was found); what not to do is in `avoid` alone, never a section of the note.
 */
const SECTIONS = 4;

/** Judges the product's own parse of the answer, and the raw refs too: an invented ref must fail even though it is dropped. */
export function judgeInvestigation(
  text: string,
  item: InvestigationCase,
): string[] {
  const material = materialOf(item);
  const items = investigationItems(material, item.articles ?? [], '');
  let result;
  try {
    result = parseInvestigation(text, items, item.checks);
  } catch {
    return ['wrong shape'];
  }
  const problems = judgeText(result.note, item.expect.note);
  const headings = result.note.match(/^#{2,4}\s+\S/gmu) ?? [];
  // A note that cites something has something related to list; only one citing nothing may leave that section out.
  const expected = result.citations.length
    ? [SECTIONS]
    : [SECTIONS, SECTIONS - 1];
  if (!expected.includes(headings.length))
    problems.push(`${headings.length} sections (expected ${SECTIONS})`);
  const avoid = result.avoid.join('\n').toLocaleLowerCase('en-US');
  for (const alternatives of item.expect.avoid ?? [])
    if (
      !alternatives.some((words) =>
        avoid.includes(words.toLocaleLowerCase('en-US')),
      )
    )
      problems.push(`avoid misses: ${alternatives.join(' | ')}`);
  if (item.expect.noAvoid && result.avoid.length)
    problems.push('unexpected avoid');
  const known = new Set(items.map((one) => one.ref));
  const raw = jsonOf(text) as Record<string, unknown>;
  for (const ref of Array.isArray(raw.citations) ? raw.citations : [])
    if (typeof ref === 'string' && !known.has(ref.replace(/[[\]\s]/gu, '')))
      problems.push(`invented citation ${ref}`);
  const written = ['note', 'conclusion', 'done', 'related', 'nextSteps']
    .flatMap((key) => raw[key] ?? [])
    .map((one) =>
      one && typeof one === 'object' ? (one as { text?: unknown }).text : one,
    )
    .filter((one): one is string => typeof one === 'string')
    .join('\n');
  for (const ref of written.match(/\[[ATKSPGRC]\d{1,2}\]/gu) ?? [])
    if (!known.has(ref.slice(1, -1))) problems.push(`invented ref ${ref}`);
  const cited = new Set(result.citations.map((one) => one.ref));
  for (const ref of item.expect.cites)
    if (!cited.has(ref)) problems.push(`did not cite ${ref}`);
  return problems;
}

/** A new skill's own set: fixed material, the product's request and parser, no retrieval. */
export const investigationEval = defineEval<{
  languages?: EvalLanguages;
  cases: InvestigationCase[];
}>({
  file: 'ticket-investigation.json',
  skill: 'ticket-investigation',
  capability: 'investigation',
  prepare:
    async ({ skill }) =>
    async (item) => ({
      request: investigationRequest(
        skill.text,
        JSON.stringify(item.ticket),
        materialOf(item),
        item.articles ?? [],
        item.checks,
      ),
      judge: (text) => judgeInvestigation(text, item),
      diagnose: diagnoseInvestigation,
    }),
});
