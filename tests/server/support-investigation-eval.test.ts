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
    summary: 'CSV export fails with E701, a known defect.',
    avoid: ['Do not promise a fix date.'],
    note,
    citations: ['K1', 'T1'],
    ...extra,
  });
const good = [
  '### Summary and status',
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
