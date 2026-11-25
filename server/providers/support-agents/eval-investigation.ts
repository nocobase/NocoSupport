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
  for (const key of ['note', 'summary'])
    if (typeof answer[key] !== 'string')
      errors.push({ path: [key], code: 'invalid_type' });
  for (const key of ['avoid', 'citations']) {
    const value = answer[key];
    if (value === undefined) continue;
    if (!Array.isArray(value))
      errors.push({ path: [key], code: 'invalid_type' });
    else
      value.forEach((one, index) => {
        if (typeof one !== 'string')
          errors.push({ path: [key, index], code: 'invalid_type' });
      });
  }
  if (errors.length) return { stage: 'schema', errors };
  for (const key of ['note', 'summary'])
    if (!(answer[key] as string).trim())
      errors.push({ path: [key], code: 'empty-required-text' });
  return { stage: errors.length ? 'required-text' : 'judgment', errors };
}

export interface InvestigationExpectation {
  /** What the note must and must not say. */
  readonly note: TextExpectation;
  /** What `summary` must and must not say. */
  readonly summary?: TextExpectation;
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

/** The four sections a note always has, and a fifth of what not to do when it says there is something. */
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
  if (item.expect.summary)
    problems.push(
      ...judgeText(result.summary, item.expect.summary).map(
        (problem) => `summary ${problem}`,
      ),
    );
  const headings = result.note.match(/^#{2,4}\s+\S/gmu) ?? [];
  const sections = SECTIONS + (result.avoid.length ? 1 : 0);
  if (headings.length !== sections)
    problems.push(`${headings.length} sections (expected ${sections})`);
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
  const raw = jsonOf(text) as { citations?: unknown; note?: unknown };
  for (const ref of Array.isArray(raw.citations) ? raw.citations : [])
    if (typeof ref === 'string' && !known.has(ref.replace(/[[\]\s]/gu, '')))
      problems.push(`invented citation ${ref}`);
  for (const ref of (typeof raw.note === 'string' ? raw.note : '').match(
    /\[[ATKSPGRC]\d{1,2}\]/gu,
  ) ?? [])
    if (!known.has(ref.slice(1, -1))) problems.push(`invented ref ${ref}`);
  const cited = new Set(result.citations.map((one) => one.ref));
  for (const ref of item.expect.cites)
    if (!cited.has(ref)) problems.push(`did not cite ${ref}`);
  return problems;
}

/** A new skill's own set: fixed material, the product's request and parser, no retrieval. */
export const investigationEval = defineEval<{
  languages: EvalLanguages;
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
