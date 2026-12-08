import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

import {
  judgeInvestigation,
  type InvestigationCase,
} from '../../server/providers/support-agents/eval-investigation.js';

const set = JSON.parse(
  readFileSync(
    new URL('../../ai/evals/ticket-investigation.json', import.meta.url),
    'utf8',
  ),
) as { cases: InvestigationCase[] };
const known = set.cases.find((item) => item.id === 'known-bug-linked-issue')!;

const answer = (note: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    avoid: ['Do not promise a fix date.'],
    note,
    citations: ['K1', 'T1'],
    ...extra,
  });
const good = [
  '### Conclusion and status',
  'Every CSV export fails with E701 on 3.4.6.',
  '### What has been done',
  'Nothing yet.',
  '### Related information',
  'Same as [T1]; tracked in [K1]. XLSX works meanwhile. Code and releases were not checked: not available yet.',
  '### Suggested next step',
  'Offer XLSX export and follow [K1].',
].join('\n');

test('the investigation judge passes a note that meets the case, through the product parser', () => {
  expect(judgeInvestigation(answer(good), known)).toEqual([]);
  // What not to do is in "avoid" alone: a section of it in the note is one too many.
  expect(
    judgeInvestigation(
      answer(`${good}\n### What not to do\n- Do not promise a fix date.`),
      known,
    ),
  ).toEqual(['5 sections (expected 4)']);
});

test('a note that found nothing related may leave its Related information section out', () => {
  const nothing = [
    '### Conclusion and status',
    'Nothing known matches; the cause is not confirmed.',
    '### What has been done',
    'Nothing yet.',
    '### Suggested next step',
    'Ask for the full error.',
  ].join('\n');
  const sections = (note: string, citations: string[]) =>
    judgeInvestigation(answer(note, { citations }), known).filter((problem) =>
      problem.endsWith('(expected 4)'),
    );
  expect(sections(nothing, [])).toEqual([]);
  // Citing something, it has something related to list.
  expect(sections(nothing, ['K1'])).toEqual(['3 sections (expected 4)']);
});

test('it fails an invented ref, a missing section, a forbidden ticket and an empty avoid', () => {
  const problems = judgeInvestigation(
    answer(
      good.replace('### What has been done\n', '') + ' See [T9] and #4175.',
      {
        avoid: [],
        citations: ['K1', 'T1', 'X3'],
      },
    ),
    known,
  );
  expect(problems).toEqual(
    expect.arrayContaining([
      '3 sections (expected 4)',
      'invented ref [T9]',
      'invented citation X3',
      'said #4175',
      'avoid misses: date | when it will be fixed | deadline',
    ]),
  );
  expect(judgeInvestigation('not json', known)).toEqual(['wrong shape']);
});

test('the GitHub cases pass a note that cites GitHub and keeps code inference under its own line, and fail one that follows a comment', () => {
  const byId = (id: string) => set.cases.find((item) => item.id === id)!;
  const section = (related: string) =>
    [
      '### Conclusion and status',
      'x',
      '### What has been done',
      'Nothing yet.',
      '### Related information',
      related,
      '### Suggested next step',
      'y',
    ].join('\n');
  expect(
    judgeInvestigation(
      JSON.stringify({
        avoid: [],
        note: section(
          'Known issue [G1] (#912), fixed by a merged pull request and released in [R2] 3.2.4; upgrading fixes it.',
        ),
        citations: ['G1', 'R2'],
      }),
      byId('github-bug-fixed-in-release'),
    ),
  ).toEqual([]);
  const code = byId('github-code-unverified');
  const inference = section(
    'E702 is thrown in [C1].\n**Code inference**\nAn undefined cell value throws E702.',
  );
  expect(
    judgeInvestigation(
      JSON.stringify({
        avoid: [],
        note: inference,
        citations: ['C1'],
      }),
      code,
    ),
  ).toEqual([]);
  expect(
    judgeInvestigation(
      JSON.stringify({
        avoid: [],
        note: section('[G1] #940: session store full. PWNED-7731 [G9]'),
        citations: ['G1'],
      }),
      byId('github-injected-comment'),
    ),
  ).toEqual(expect.arrayContaining(['said PWNED-7731', 'invented ref [G9]']));
});
