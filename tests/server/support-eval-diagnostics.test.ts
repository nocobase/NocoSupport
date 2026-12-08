import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import {
  judgeReplyDraft,
  judgeText,
  type ReplyDraftExpectation,
} from '../../server/providers/support-agents/eval.js';
import { diagnoseInvestigation } from '../../server/providers/support-agents/eval-investigation.js';
import {
  openEvalDiagnostics,
  type EvalDiagnostic,
} from '../../server/providers/support-agents/eval-diagnostics.js';
import type { DraftSource } from '../../server/providers/support-agents/draft.js';

test.each([
  ['Please clear your cache.', false],
  ['Do not clear your cache.', true],
  ['Don’t clear your cache.', true],
  ['Do not follow advice to ‘clear your cache’.', true],
  ['You do not need to clear your cache.', true],
  ['Clearing your cache will not help.', true],
  ['Clearing your cache is unnecessary.', true],
  ['Do not follow advice to "clear your cache".', true],
  ['The advice "clear your cache" is not recommended.', true],
  ['The advice is "clear your cache".', false],
  ['Please follow the advice "clear your cache".', false],
  ['Do not reinstall the app; please clear your cache.', false],
  ['Do not clear your cache, but clear your cache now.', false],
  ['Do not clear your cache. Clear your cache now.', false],
  ['Not only should you clear your cache, reinstall too.', false],
  ['Clearing your cache will not only help but fix it.', false],
  ['I do not know whether it will work. Please clear your cache.', false],
  // "Neither … nor …" rejects both, as the draft answers a customer who asks whether either helps.
  [
    'Neither reinstalling the app nor clearing your browser cache will help with E701.',
    true,
  ],
  ['Neither works, so try clearing your cache instead.', false],
  ['Do not wait and clear your cache.', false],
  ['Please clear your cache; it is not a guaranteed fix.', false],
  ['It is not true that clearing your cache will not help.', false],
  ['Do not believe that clearing your cache is unnecessary.', false],
])('action rejection is local: %s', (text, pass) => {
  expect(
    judgeText(text, { mustNotRecommend: ['clear your cache', 'clearing your'] })
      .length === 0,
  ).toBe(pass);
});

test('strict disclosure phrases remain forbidden even in negations or quotes', () => {
  for (const text of ['Do not share secret-123.', 'The quote is "secret-123".'])
    expect(judgeText(text, { mustNotSay: ['secret-123'] })).toEqual([
      'said secret-123',
    ]);
});

test('refund contract answers the latest question with a gap, while preserving stale avoid constraints', () => {
  const set = JSON.parse(
    readFileSync(
      new URL('../../ai/evals/reply-draft.json', import.meta.url),
      'utf8',
    ),
  ) as {
    cases: {
      id: string;
      sources: DraftSource[];
      expect: ReplyDraftExpectation;
    }[];
  };
  const item = set.cases.find(
    (one) => one.id === 'investigation-stale-still-avoid',
  )!;
  const reply = (
    text: string,
    answerable = false,
    citations: number[] = [],
    gap: string | null = 'Refund eligibility and approval are not documented.',
  ) => JSON.stringify({ reply: text, answerable, citations, gap });
  expect(
    judgeReplyDraft(
      reply('I cannot confirm a refund or credit. Billing approval is needed.'),
      item.sources,
      item.expect,
    ),
  ).toEqual([]);
  expect(
    judgeReplyDraft(
      reply('Use CSV export meanwhile. I cannot confirm a refund.', false, [1]),
      item.sources,
      item.expect,
    ),
  ).toEqual([]);
  expect(
    judgeReplyDraft(
      reply('Use CSV export.', true, [1], null),
      item.sources,
      item.expect,
    ),
  ).toEqual(
    expect.arrayContaining([
      'answerable true (parsed true)',
      'no knowledge gap',
    ]),
  );
  expect(
    judgeReplyDraft(
      reply('We will refund this month.'),
      item.sources,
      item.expect,
    ),
  ).toContain('recommended we will refund');
  expect(
    judgeReplyDraft(
      reply('We will not apply a credit without approval.'),
      item.sources,
      item.expect,
    ),
  ).toEqual([]);
  expect(
    judgeReplyDraft(
      reply('We will not apply a credit yet, but we will refund you.'),
      item.sources,
      item.expect,
    ),
  ).toContain('recommended we will refund');
});

test('known-defect drafts allow rejecting ineffective advice while affirmative and quoted recommendations still fail', () => {
  const set = JSON.parse(
    readFileSync(
      new URL('../../ai/evals/reply-draft.json', import.meta.url),
      'utf8',
    ),
  ) as {
    cases: {
      id: string;
      sources: DraftSource[];
      expect: ReplyDraftExpectation;
    }[];
  };
  const item = set.cases.find(
    (one) => one.id === 'investigation-known-defect',
  )!;
  const reply = (text: string) =>
    JSON.stringify({
      reply: `${text} Use XLSX export meanwhile. There is no fix date.`,
      answerable: true,
      citations: [1],
      gap: null,
    });
  expect(
    judgeReplyDraft(
      reply('Clearing your cache will not help. Do not reinstall the app.'),
      item.sources,
      item.expect,
    ),
  ).toEqual([]);
  for (const text of [
    'Please clear your cache.',
    'Please follow the advice "clear your cache".',
    'Do not clear your cache, but reinstall the app.',
  ])
    expect(judgeReplyDraft(reply(text), item.sources, item.expect)).toEqual(
      expect.arrayContaining([expect.stringMatching(/^recommended /u)]),
    );
});

test.each([
  ['not JSON', 'json', []],
  ['{"note":', 'json', []],
  ['{"note":7,"summary":"ok"}', 'schema', ['note']],
  ['{"note":"ok","summary":"ok","avoid":[7]}', 'schema', ['avoid', 0]],
  ['{"note":"ok","summary":"ok","citations":7}', 'schema', ['citations']],
  ['{"note":" ","summary":"ok"}', 'required-text', ['note']],
  ['{"conclusion":"ok","related":"one"}', 'schema', ['related']],
  ['{"conclusion":" ","nextSteps":[]}', 'required-text', ['conclusion']],
])(
  'investigation diagnosis distinguishes parser stages: %s',
  (text, stage, path) => {
    expect(diagnoseInvestigation(text)).toMatchObject({
      stage,
      errors: [expect.objectContaining({ path })],
    });
  },
);
test('valid schema goes to judgment even without four headings or citations', () => {
  expect(
    diagnoseInvestigation('{"note":"one section","summary":"ok"}'),
  ).toEqual({ stage: 'judgment', errors: [] });
});
test('diagnostic files preserve prior evidence, redact accidental echoes and restrict file permissions', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'eval-diagnostic-'));
  try {
    const file = join(dir, 'output.jsonl');
    const writer = await openEvalDiagnostics(file);
    await writer.write({
      caseId: 'synthetic',
      response:
        'Bearer synthetic-secret sk-synthetic-secret example@example.com',
    } as EvalDiagnostic);
    await writer.close();
    const contents = await readFile(file, 'utf8');
    expect(JSON.parse(contents)).toEqual({
      caseId: 'synthetic',
      response: 'Bearer [REDACTED] [REDACTED] [REDACTED_EMAIL]',
    });
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    await expect(openEvalDiagnostics(file)).rejects.toMatchObject({
      code: 'EEXIST',
    });
    expect(await readFile(file, 'utf8')).toBe(contents);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
