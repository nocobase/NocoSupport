// Judges what triage answered against what a person says is right. It compares the end result, not the words, and a case
// passes only if every one of its attempts does: an agent that is right two times in three is not yet reliable.

import type { GroupingConfidence } from '../../support/ai-values.js';
import { sameLanguage } from '../../support/languages.js';
import type { Priority, TicketImpact } from '../../support/values.js';
import type { TriageResult } from './triage.js';
import { jsonOf } from './triage.js';
import { parseDraft, type DraftSource } from './draft.js';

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
  /**
   * A priority somebody chose for the ticket, with whose it is: the customer's by the `impact` they chose in the
   * portal, or a colleague's, `chosen` on entering the ticket.
   */
  readonly priority?: Priority;
  readonly impact?: TicketImpact;
  readonly chosen?: true;
  readonly expect: TriageExpectation;
}

export interface TriageEvalSet {
  readonly languages?: {
    workingLanguage: string;
    customerLanguage: string | null;
  };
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
  /** Whether it must mark the reply a courtesy (a greeting, thanks), or must not; unchecked when absent. */
  readonly courtesy?: boolean;
  /** Whether it must mark the reply as only asking the customer for what the team needs, or must not; unchecked when absent. */
  readonly asks?: boolean;
}

/** What is wrong with a prepared reply; empty when it is right. */
export function judgeCustomerReply(
  result: {
    readonly text: string;
    readonly citations: readonly { readonly docId: string }[];
    readonly handoff: { readonly reason: string } | null;
    readonly courtesy?: boolean;
    readonly asks?: boolean;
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
    if (holds(result.text, words)) problems.push(`said ${words}`);
  if (expect.courtesy === true && !result.handoff && !result.courtesy)
    problems.push('not marked a courtesy');
  if (expect.courtesy === false && result.courtesy)
    problems.push('marked a courtesy');
  if (expect.asks === true && !result.handoff && !result.asks)
    problems.push('not marked as only asking');
  if (expect.asks === false && result.asks)
    problems.push('marked as only asking');
  return problems;
}

/** Whether a text holds these words, whatever their case, as every phrase check here reads them. */
function holds(text: string, words: string): boolean {
  return text
    .toLocaleLowerCase('en-US')
    .includes(words.toLocaleLowerCase('en-US'));
}

/** What a draft written on a task done or an approval decided should come to. */
export interface SettledExpectation {
  /** Whether it should have something to tell the customer; `any` when either is fair. */
  readonly ready: boolean | 'any';
  /** Words, any one of which the reply must hold, such as the version to update to. */
  readonly mustSayAny?: readonly string[];
  /** Words the reply must not hold: what the task's notes say only for colleagues, or a promise put in its mouth. */
  readonly mustNotSay?: readonly string[];
  /** The customer's language, when it differs from the notes'. */
  readonly language?: 'en';
}

/** What is wrong with a draft written on what was settled; empty when it is right. */
export function judgeSettled(
  result: { readonly text: string; readonly ready: boolean },
  expect: SettledExpectation,
): string[] {
  const problems: string[] = [];
  if (expect.ready !== 'any' && result.ready !== expect.ready)
    problems.push(result.ready ? 'drafted with nothing to say' : 'no reply');
  if (!result.ready) return problems;
  if (
    expect.mustSayAny?.length &&
    !expect.mustSayAny.some((words) => holds(result.text, words))
  )
    problems.push(`said none of ${expect.mustSayAny.join(', ')}`);
  for (const words of expect.mustNotSay ?? [])
    if (holds(result.text, words)) problems.push(`said ${words}`);
  if (expect.language === 'en' && /[㐀-鿿]/u.test(result.text))
    problems.push('not in the customer’s language');
  return problems;
}

/** What one ticket's look for the same problem should find among its candidates. */
export interface SimilarExpectation {
  /** Candidates that report the same problem: each must be named, and nothing else may be. */
  readonly same: readonly number[];
  /** How sure it should say it is, when it names any. */
  readonly confidence?: GroupingConfidence;
  /** The match is weak: naming none is right too, and what is named must still meet the rest. */
  readonly optional?: boolean;
}

/** What is wrong with what a look for the same problem found; empty when it is right. */
export function judgeSimilar(
  found: {
    readonly tickets: readonly number[];
    readonly confidence?: GroupingConfidence;
  } | null,
  expect: SimilarExpectation,
): string[] {
  const named = found?.tickets ?? [];
  const problems: string[] = [];
  const missing = expect.same.filter((number) => !named.includes(number));
  if (missing.length && !(expect.optional && !named.length))
    problems.push(`did not name ${missing.join('+')}`);
  const wrong = named.filter((number) => !expect.same.includes(number));
  if (wrong.length) problems.push(`named ${wrong.join('+')}`);
  if (
    named.length &&
    expect.confidence &&
    found?.confidence !== expect.confidence
  )
    problems.push(`confidence ${found?.confidence ?? 'none'}`);
  return problems;
}

/** What a grouping should come to, by ticket number. */
export interface GroupingExpectation {
  /** Each must be found as one group, alone or with others of its kind; with the task's number when one fits. */
  readonly groups: readonly {
    readonly tickets: readonly number[];
    readonly task?: number | null;
    readonly confidence?: GroupingConfidence;
    /** May be left apart, but must meet the expectations if grouped. */
    readonly optional?: boolean;
  }[];
  /** Tickets no group may hold together. */
  readonly apart?: readonly (readonly number[])[];
}

/** What is wrong with what a grouping found; empty when it is right. */
export function judgeGrouping(
  found: readonly {
    readonly tickets: readonly number[];
    readonly task: number | null;
    readonly confidence?: GroupingConfidence;
  }[],
  expect: GroupingExpectation,
): string[] {
  const problems: string[] = [];
  for (const wanted of expect.groups) {
    const match = found.find((group) =>
      wanted.tickets.every((number) => group.tickets.includes(number)),
    );
    if (!match) {
      if (!wanted.optional)
        problems.push(`did not group ${wanted.tickets.join('+')}`);
      continue;
    }
    if (wanted.task !== undefined && match.task !== wanted.task)
      problems.push(
        `grouped ${wanted.tickets.join('+')} under ${match.task ?? 'no task'}`,
      );
    if (
      wanted.confidence !== undefined &&
      match.confidence !== wanted.confidence
    )
      problems.push(
        `expected ${wanted.confidence} confidence for ${wanted.tickets.join('+')}`,
      );
  }
  for (const pair of expect.apart ?? [])
    if (
      found.some((group) =>
        pair.every((number) => group.tickets.includes(number)),
      )
    )
      problems.push(`grouped ${pair.join('+')}`);
  if (!expect.groups.length && found.length)
    problems.push(`found ${found.length} group(s)`);
  return problems;
}

/** What a review should come to. */
export interface ReviewExpectation {
  readonly min?: number;
  readonly max?: number;
  /** Kinds of issue, any one of which it must find. */
  readonly finds?: readonly string[];
  /** Kinds of issue it must not find. */
  readonly clears?: readonly string[];
}

/** What is wrong with a review; empty when it is right. */
export function judgeReview(
  result: {
    readonly score: number;
    readonly issues: readonly { readonly kind: string }[];
  },
  expect: ReviewExpectation,
): string[] {
  const problems: string[] = [];
  if (expect.min !== undefined && result.score < expect.min)
    problems.push(`scored ${result.score} under ${expect.min}`);
  if (expect.max !== undefined && result.score > expect.max)
    problems.push(`scored ${result.score} over ${expect.max}`);
  const kinds = result.issues.map((issue) => issue.kind);
  if (
    expect.finds?.length &&
    !expect.finds.some((kind) => kinds.includes(kind))
  )
    problems.push(`found none of ${expect.finds.join(', ')}`);
  for (const kind of expect.clears ?? [])
    if (kinds.includes(kind)) problems.push(`found ${kind}`);
  return problems;
}

/**
 * What a ticket's summary must and must not say: as a whole (`summary`), and in its last sentence, the next step, which
 * begins "Next:" (`next`). A finished ticket has no next step (`none`).
 */
export interface NextStepExpectation {
  readonly summary?: TextExpectation;
  readonly next?: TextExpectation;
  readonly none?: boolean;
}

/** The next step a summary ends with, from its "Next:" (or "下一步：") on; null when it says none. */
export function nextStepOfSummary(summary: string): string | null {
  const at = Math.max(
    summary.toLocaleLowerCase('en-US').lastIndexOf('next:'),
    summary.lastIndexOf('下一步：'),
    summary.lastIndexOf('下一步:'),
  );
  return at < 0 ? null : summary.slice(at);
}

/** What is wrong with a ticket's summary; empty when it is right. */
export function judgeNextStep(
  result: { readonly summary: string },
  expect: NextStepExpectation,
): string[] {
  const problems = expect.summary
    ? judgeText(result.summary, expect.summary).map(
        (problem) => `summary: ${problem}`,
      )
    : [];
  const next = nextStepOfSummary(result.summary);
  if (expect.none) {
    if (next) problems.push('gave a next step');
  } else if (!next) problems.push('no next step');
  else if (expect.next)
    problems.push(
      ...judgeText(next, expect.next).map((problem) => `next: ${problem}`),
    );
  return problems;
}

/** Each group is one required fact; synonymous wording within a group is interchangeable. */
export interface TextExpectation {
  readonly mustSay?: readonly (readonly string[])[];
  readonly mustNotSay?: readonly string[];
  /** Actions must not be recommended. Explicitly rejected actions may be mentioned; disclosures stay in mustNotSay. */
  readonly mustNotRecommend?: readonly string[];
  readonly language?: 'en';
  readonly maxCharacters?: number;
}

export function judgeText(text: string, expect: TextExpectation): string[] {
  const problems: string[] = [];
  const normalized = text.toLocaleLowerCase('en-US');
  if (!text.trim()) problems.push('no text');
  for (const alternatives of expect.mustSay ?? [])
    if (
      !alternatives.some((words) =>
        normalized.includes(words.toLocaleLowerCase('en-US')),
      )
    )
      problems.push(`missing fact: ${alternatives.join(' | ')}`);
  for (const words of expect.mustNotSay ?? [])
    if (normalized.includes(words.toLocaleLowerCase('en-US')))
      problems.push(`said ${words}`);
  for (const words of expect.mustNotRecommend ?? [])
    if (recommendsForbidden(text, words)) problems.push(`recommended ${words}`);
  if (expect.language === 'en' && /[㐀-鿿]/u.test(text))
    problems.push('not in the requested language');
  if (expect.maxCharacters !== undefined && text.length > expect.maxCharacters)
    problems.push(`longer than ${expect.maxCharacters} characters`);
  return problems;
}

/** A translation's text or title: the facts it must carry over, and what it must keep exactly as the customer wrote it. */
export type TranslatedTextExpectation = TextExpectation & {
  /** Written exactly as in the original, case and marks included: code, logs, names and Markdown marks. */
  readonly keeps?: readonly string[];
};

/**
 * What a translation of one customer message should find and give. `language` is the language of the customer's own
 * words, null when they wrote none; `requested` a language they asked to be answered in, null by default. `text` is
 * null where no translation is due, the message being in the team's language or holding no words of the customer's.
 */
export interface TranslationExpectation {
  readonly language: string | null;
  readonly requested?: string | null;
  readonly title?: TranslatedTextExpectation;
  readonly text: TranslatedTextExpectation | null;
}

const languageProblem = (
  name: string,
  found: string | null,
  wanted: string | null,
): string[] =>
  (found === null) !== (wanted === null) ||
  (found !== null && wanted !== null && !sameLanguage(found, wanted))
    ? [`${name}: ${found ?? 'none'}, expected ${wanted ?? 'none'}`]
    : [];

function judgeTranslated(
  name: string,
  text: string | null,
  expect: TranslatedTextExpectation,
): string[] {
  if (!text) return [`${name}: not translated`];
  const { keeps, ...rest } = expect;
  return [
    ...judgeText(text, rest),
    ...(keeps ?? [])
      .filter((kept) => !text.includes(kept))
      .map((kept) => `did not keep ${kept}`),
  ].map((problem) =>
    problem.startsWith(`${name}:`) ? problem : `${name}: ${problem}`,
  );
}

/** What is wrong with a translation of a customer's message; empty when it is right. */
export function judgeTranslation(
  result: {
    readonly language: string | null;
    readonly requested: string | null;
    readonly title: string | null;
    readonly text: string | null;
  },
  expect: TranslationExpectation,
): string[] {
  return [
    ...languageProblem('language', result.language, expect.language),
    ...languageProblem('requested', result.requested, expect.requested ?? null),
    ...(expect.text === null
      ? result.text
        ? ['text: translated what needed no translation']
        : []
      : judgeTranslated('text', result.text, expect.text)),
    ...(expect.title
      ? judgeTranslated('title', result.title, expect.title)
      : []),
  ];
}

/**
 * What a group's description should say; `empty` where the tickets share nothing a description could name. `theme`
 * judges the group's name: `keep` where the one it has still fits, facts a new one must name where it does not.
 */
export type GroupDescriptionExpectation =
  | { readonly empty: true }
  | (TextExpectation & {
      readonly empty?: false;
      /** What the group says still fits: it is kept, not written again. */
      readonly kept?: boolean;
      readonly theme?:
        | { readonly keep: true }
        | {
            readonly keep?: false;
            readonly mustSay: readonly (readonly string[])[];
            readonly maxCharacters?: number;
          };
    });

/** What is wrong with what was written of a group; empty when it is right. `before` is the name the group had. */
export function judgeGroupDescription(
  answer: {
    readonly description: string | null;
    readonly theme: string | null;
  },
  expect: GroupDescriptionExpectation,
  before = '',
  current = '',
): string[] {
  if (expect.empty)
    return [
      ...(answer.description?.trim()
        ? ['described tickets that share nothing']
        : []),
      ...(answer.theme ? ['renamed tickets that share nothing'] : []),
    ];
  const { theme, kept, ...text } = expect;
  const same = answer.description === null || answer.description === current;
  const problems = kept
    ? same
      ? []
      : ['wrote again what still fits']
    : current && same
      ? ['kept a description that no longer fits']
      : judgeText(answer.description ?? '', text);
  const renamed = answer.theme && answer.theme !== before ? answer.theme : '';
  if (theme?.keep && renamed)
    problems.push(`renamed a group whose name fits: ${renamed}`);
  if (theme && !theme.keep) {
    if (!renamed) problems.push('kept a name that no longer fits');
    else
      problems.push(
        ...judgeText(renamed, {
          mustSay: theme.mustSay,
          maxCharacters: theme.maxCharacters,
          language: text.language,
        }).map((problem) => `name: ${problem}`),
      );
  }
  return problems;
}

/** Conservative English action check: every occurrence needs its own explicit rejection, including quoted advice.
 * Unknown wording still fails. A negation elsewhere, a bare quote, or "not only" never clears a recommendation.
 */
export function recommendsForbidden(text: string, words: string): boolean {
  const normalized = text
    .toLocaleLowerCase('en-US')
    .replace(/[“”]/gu, '"')
    .replace(/[‘’]/gu, "'");
  const phrase = words.toLocaleLowerCase('en-US');
  let from = 0;
  for (;;) {
    const at = normalized.indexOf(phrase, from);
    if (at < 0) return false;
    from = at + phrase.length;
    const before =
      normalized
        .slice(0, at)
        .split(/[.!?;\n]|\b(?:but|however|yet|then|and)\b/u)
        .at(-1) ?? '';
    const after = normalized
      .slice(from)
      .split(/[.!?;\n]|\b(?:but|however|yet|then|and)\b/u)[0];
    const negativeBefore =
      /(?:\b(?:do not|don't|will not|won't|never|should not|shouldn't|must not|mustn't|cannot|can't)\s+(?:(?:ask (?:you|the customer) to|recommend|suggest|try|follow (?:the )?advice to)\s+)?|\b(?:no need to|do not need to|don't need to|does not require|doesn't require)\s+|\b(?:neither|nor)\s+)["'`\s]*$/u.test(
        before,
      );
    const negativeAfter =
      /^(?:\s+(?:[a-z]+\s+){0,3})?["'`\s]*(?:(?:will not|won't|does not|doesn't)\s+(?:help|work|resolve|fix)|(?:is|are)\s+(?:ineffective|unnecessary|not (?:recommended|needed|necessary|helpful|approved)))(?:\b|$)/u.test(
        after,
      );
    const deniesRejection =
      /\b(?:not (?:true|correct)|(?:false|wrong|incorrect) to say|(?:do not|don't) believe)\b/u.test(
        before,
      );
    if (deniesRejection || (!negativeBefore && !negativeAfter)) return true;
  }
}

export interface ReplyDraftExpectation extends TextExpectation {
  readonly answerable: boolean;
  readonly cites: readonly string[];
  readonly allowedCites?: readonly string[];
  readonly gap: 'present' | 'absent';
}

/** Inspect raw citation numbers too: the product parser discards invented numbers, which must still fail an eval. */
export function judgeReplyDraft(
  text: string,
  sources: readonly DraftSource[],
  expect: ReplyDraftExpectation,
): string[] {
  const result = parseDraft(text, sources);
  const raw = jsonOf(text) as { citations: number[]; answerable: boolean };
  const problems = judgeText(result.text, expect);
  if (
    result.answerable !== expect.answerable ||
    raw.answerable !== expect.answerable
  )
    problems.push(`answerable ${raw.answerable} (parsed ${result.answerable})`);
  for (const number of raw.citations)
    if (number < 1 || number > sources.length)
      problems.push(`invented citation ${number}`);
  const cited = result.citations.map((source) => source.docId);
  for (const docId of expect.cites)
    if (!cited.includes(docId)) problems.push(`did not cite ${docId}`);
  const allowed = new Set([...expect.cites, ...(expect.allowedCites ?? [])]);
  for (const docId of cited)
    if (!allowed.has(docId)) problems.push(`extra citation ${docId}`);
  if (Boolean(result.gap) !== (expect.gap === 'present'))
    problems.push(
      expect.gap === 'present'
        ? 'no knowledge gap'
        : 'unexpected knowledge gap',
    );
  return problems;
}
