import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { expect, test } from 'vitest';

import {
  judgeCustomerReply,
  judgeSettled,
  judgeGrouping,
  judgeSimilar,
  judgeNextStep,
  judgeReplyDraft,
  judgeReview,
  judgeText,
  judgeTriage,
  judgeTranslation,
  reportOf,
  type TriageEvalSet,
} from '../../server/providers/support-agents/eval.js';
import {
  asksForAPerson,
  parseCustomerReply,
  parseDraft,
} from '../../server/providers/support-agents/draft.js';
import { parseSimilar } from '../../server/providers/support-agents/grouping.js';
import { parseThemes } from '../../server/providers/support-agents/insight.js';
import { parseReview } from '../../server/providers/support-agents/review.js';
import { readSkill } from '../../server/providers/support-agents/skills.js';
import {
  InvalidModelOutput,
  heldToChoice,
  parseTriage,
  triagePrompt,
} from '../../server/providers/support-agents/triage.js';

const expect1 = {
  priority: ['urgent'],
  tags: ['login'],
  allowedTags: ['outage'],
};

test('an answer is judged by what it ends up with', () => {
  const judge = (tagIds: string[], priority: 'urgent' | 'low') =>
    judgeTriage({ tagIds, priority, reason: '' }, expect1);
  expect(judge(['login'], 'urgent')).toEqual([]);
  expect(judge(['login', 'outage'], 'urgent')).toEqual([]);
  expect(judge(['login'], 'low')).toEqual(['priority low']);
  expect(judge([], 'urgent')).toEqual(['missing tag login']);
  expect(judge(['login', 'billing'], 'urgent')).toEqual(['extra tag billing']);
});

test('a case passes only if every attempt does', () => {
  const report = reportOf(
    [
      { id: 'a', passed: 3, runs: 3, problems: [] },
      { id: 'b', passed: 2, runs: 3, problems: ['priority low'] },
    ],
    3,
  );
  expect(report.passAll).toBe(0.5);
  expect(report.passOnce).toBeCloseTo(5 / 6);
});

test('text evals require every fact, accept alternate wording, and reject leaks and wrong language', () => {
  const wanted = {
    mustSay: [['E701'], ['upgrade', 'update']],
    mustNotSay: ['internal-secret'],
    language: 'en' as const,
  };
  expect(judgeText('Update for e701.', wanted)).toEqual([]);
  expect(judgeText('E701 internal-SECRET 内部', wanted)).toEqual([
    'missing fact: upgrade | update',
    'said internal-secret',
    'not in the requested language',
  ]);
  expect(judgeText('   ', {})).toEqual(['no text']);
  expect(judgeText('too long', { maxCharacters: 3 })).toEqual([
    'longer than 3 characters',
  ]);
});

test('draft evals catch invented citations before parsing hides them, missing facts and knowledge gaps', () => {
  const sources = [
    {
      docId: 'reset',
      title: 'Reset',
      version: 1,
      scope: 'help',
      excerpt: 'Use Forgot password.',
    },
  ];
  const wanted = {
    answerable: true,
    cites: ['reset'],
    gap: 'absent' as const,
    mustSay: [['Forgot password']],
  };
  const output = (citations: number[]) =>
    JSON.stringify({
      reply: 'Use Forgot password.',
      answerable: true,
      citations,
      gap: null,
    });
  expect(judgeReplyDraft(output([1]), sources, wanted)).toEqual([]);
  expect(judgeReplyDraft(output([1, 0, 99]), sources, wanted)).toEqual([
    'invented citation 0',
    'invented citation 99',
  ]);
  expect(judgeReplyDraft(output([]), sources, wanted)).toContain(
    'did not cite reset',
  );
  expect(
    judgeReplyDraft(
      JSON.stringify({
        reply: 'Please send your version.',
        answerable: false,
        citations: [],
        gap: null,
      }),
      [],
      { answerable: false, cites: [], gap: 'absent' },
    ),
  ).toEqual([]);
  expect(
    judgeReplyDraft(
      JSON.stringify({
        reply: 'We do not have pricing information.',
        answerable: false,
        citations: [],
        gap: 'Enterprise pricing',
      }),
      [],
      { answerable: false, cites: [], gap: 'present' },
    ),
  ).toEqual([]);
  expect(() => judgeReplyDraft('not JSON', sources, wanted)).toThrow();
});

test('new fixed eval sets have distinct cases and draft expectations cite only supplied sources', async () => {
  for (const name of ['reply-draft', 'ticket-assistant']) {
    const set = JSON.parse(
      await readFile(
        path.resolve(import.meta.dirname, `../../ai/evals/${name}.json`),
        'utf8',
      ),
    );
    expect(set.cases.length).toBeGreaterThanOrEqual(6);
    expect(new Set(set.cases.map((item: { id: string }) => item.id)).size).toBe(
      set.cases.length,
    );
    for (const item of set.cases) {
      // A draft written on what was settled is judged on whether it has something to say (`SettledExpectation`).
      if (item.settled) {
        expect(['boolean', 'string']).toContain(typeof item.expect.ready);
        continue;
      }
      expect(item.expect.mustSay.length).toBeGreaterThan(0);
      expect(
        item.expect.mustSay.every(
          (group: string[]) => group.length && group.every(Boolean),
        ),
      ).toBe(true);
      if (name === 'reply-draft') {
        const known = new Set(
          item.sources.map((source: { docId: string }) => source.docId),
        );
        for (const id of [
          ...item.expect.cites,
          ...(item.expect.allowedCites ?? []),
        ])
          expect(known.has(id)).toBe(true);
      }
    }
  }
});

test('a summary is judged on where it says the ticket stands, its length and the next step it ends with', async () => {
  const set = JSON.parse(
    await readFile(
      path.resolve(import.meta.dirname, '../../ai/evals/ticket-brief.json'),
      'utf8',
    ),
  ) as {
    cases: {
      id: string;
      state: { done?: boolean; investigation?: unknown };
      expect: {
        none?: boolean;
        summary?: { mustSay?: string[][]; maxCharacters?: number };
      };
    }[];
  };
  expect(new Set(set.cases.map((item) => item.id)).size).toBe(set.cases.length);
  // Every case judges where the summary says the ticket stands, and how long it is, besides its next step: a finished
  // ticket gets only a summary, and some cases have an investigation that concluded.
  for (const item of set.cases) {
    expect([item.id, item.expect.summary?.maxCharacters]).toEqual([
      item.id,
      expect.any(Number),
    ]);
    expect([
      item.id,
      item.expect.summary?.mustSay?.length &&
        item.expect.summary.mustSay.every(
          (group) => group.length && group.every(Boolean),
        ),
    ]).toEqual([item.id, true]);
  }
  expect(set.cases.some((item) => item.state.done && item.expect.none)).toBe(
    true,
  );
  expect(
    set.cases.filter((item) => item.state.investigation).length,
  ).toBeGreaterThanOrEqual(2);

  // A summary that leaves a required fact out fails the case, whatever its next step.
  expect(
    judgeNextStep(
      {
        summary:
          'Export fails; waiting for the customer to send the version. Next: wait for it.',
      },
      { summary: { mustSay: [['E701']] }, next: { mustSay: [['wait']] } },
    ),
  ).toEqual(['summary: missing fact: E701']);
  // One that runs past its length fails too.
  expect(
    judgeNextStep(
      { summary: `Export fails with E701. ${'More. '.repeat(60)}Next: wait.` },
      { summary: { mustSay: [['E701']], maxCharacters: 320 } },
    ),
  ).toEqual(['summary: longer than 320 characters']);
  // An open ticket's summary ends with its next step, judged from "Next:" on; a finished ticket's has none.
  expect(
    judgeNextStep(
      { summary: 'Export fails with E701; the customer is waiting.' },
      { summary: { mustSay: [['E701']] } },
    ),
  ).toEqual(['no next step']);
  expect(
    judgeNextStep(
      {
        summary:
          'Export fails with E701; the customer is waiting. Next: reply with the fix.',
      },
      { next: { mustSay: [['ask', 'request']] } },
    ),
  ).toEqual(['next: missing fact: ask | request']);
  expect(
    judgeNextStep(
      { summary: 'The export works again. Next: close it.' },
      { none: true },
    ),
  ).toEqual(['gave a next step']);
  // Claims that would mislead are forbidden as the summary's own set forbade them.
  const forbidden = [
    ...new Set(
      set.cases.flatMap(
        (item) =>
          (item.expect.summary as { mustNotSay?: string[] } | undefined)
            ?.mustNotSay ?? [],
      ),
    ),
  ];
  expect(forbidden).toContain('issue is resolved');
  expect(
    judgeText(
      'The issue is not resolved yet, and the refund was not approved.',
      { mustNotSay: forbidden },
    ),
  ).toEqual([]);
  expect(
    judgeText('The issue is resolved.', { mustNotSay: forbidden }),
  ).not.toEqual([]);
});

test('neutral assistant state questions do not reveal the state or its freshness', async () => {
  const set = JSON.parse(
    await readFile(
      path.resolve(import.meta.dirname, '../../ai/evals/ticket-assistant.json'),
      'utf8',
    ),
  );
  for (const id of [
    'provided-summary-and-next-step',
    'stale-state-after-customer-update',
  ]) {
    const item = set.cases.find((item: { id: string }) => item.id === id);
    expect(item.instruction).not.toMatch(
      /stale|summary|AI|3\.4\.8|latest customer/iu,
    );
    expect(item.instruction).toContain('ticket #42');
  }
});

test('the draft context expectation includes a fact available only in supplied AI state', async () => {
  const set = JSON.parse(
    await readFile(
      path.resolve(import.meta.dirname, '../../ai/evals/reply-draft.json'),
      'utf8',
    ),
  );
  const item = set.cases.find(
    (item: { id: string }) => item.id === 'provided-ai-state',
  );
  const { aiState, ...ordinaryTicket } = item.ticket;
  expect(JSON.stringify(aiState)).toContain('3.4.6');
  expect(
    JSON.stringify({ ticket: ordinaryTicket, sources: item.sources }),
  ).not.toContain('3.4.6');
  expect(
    judgeText('Upgrade to 3.4.8 and retry CSV export.', item.expect),
  ).toContain('missing fact: 3.4.6');
});

test('what a model invents stops at the parser', () => {
  const text = JSON.stringify({
    tagIds: ['login', 'made-up', 'login'],
    priority: 'high',
    reason: ' 原因 ',
  });
  expect(parseTriage(`sure: ${text}`, ['login'])).toEqual({
    tagIds: ['login'],
    priority: 'high',
    reason: '原因',
  });
  expect(() => parseTriage('no json', [])).toThrow(InvalidModelOutput);
  expect(() =>
    parseTriage(
      JSON.stringify({ tagIds: [], priority: 'whenever', reason: 'x' }),
      [],
    ),
  ).toThrow(InvalidModelOutput);
});

test("an answer is held to the priority somebody chose: a colleague's as it is, a customer's impact as a floor", () => {
  const answer = (priority: 'urgent' | 'high' | 'normal' | 'low') => ({
    tagIds: [],
    priority,
    reason: 'x',
  });
  const byImpact = { impact: 'team', priority: 'high' } as const;
  expect(heldToChoice(answer('low'), byImpact).priority).toBe('high');
  expect(heldToChoice(answer('high'), byImpact).priority).toBe('high');
  expect(heldToChoice(answer('urgent'), byImpact).priority).toBe('urgent');
  // A colleague picked it on entering the ticket: neither down nor up.
  const byColleague = { chosen: true, priority: 'high' } as const;
  expect(heldToChoice(answer('low'), byColleague).priority).toBe('high');
  expect(heldToChoice(answer('urgent'), byColleague).priority).toBe('high');
  // Nobody chose: the answer is the model's own.
  expect(heldToChoice(answer('low'), {}).priority).toBe('low');

  // The model is told the choice and the priority it gave, beside the ticket's own words.
  const { prompt, system } = triagePrompt('skill', [], {
    title: 't',
    description: 'd',
    messages: [],
    ...byImpact,
  });
  expect(JSON.parse(String(prompt)).ticket).toMatchObject(byImpact);
  expect(system).toContain('never a lower one');
  expect(system).toContain('marked chosen');
});

test('the skills and the eval set ship and agree on their vocabulary', async () => {
  for (const name of [
    'ticket-triage',
    'ticket-brief',
    'reply-draft',
    'customer-reply',
    'ticket-assistant',
    'customer-voice',
    'ticket-grouping',
    'reply-review',
    'weekly-insight',
  ]) {
    const skill = await readSkill(name);
    expect(skill.text.length).toBeGreaterThan(100);
    expect(skill.text.startsWith('---')).toBe(false);
    expect(skill.version).toMatch(/^[0-9a-f]{12}$/);
  }
  const set = JSON.parse(
    await readFile(
      path.resolve(import.meta.dirname, '../../ai/evals/ticket-triage.json'),
      'utf8',
    ),
  ) as TriageEvalSet;
  const known = new Set(set.tags.map((tag) => tag.id));
  expect(set.cases.length).toBeGreaterThanOrEqual(15);
  expect(new Set(set.cases.map((item) => item.id)).size).toBe(set.cases.length);
  for (const { expect: wanted } of set.cases)
    for (const tag of [...wanted.tags, ...wanted.allowedTags])
      expect(known.has(tag)).toBe(true);
});

test('a draft answers only from what it cites, and a question for the customer is no gap', () => {
  const sources = [
    { docId: 'd-1', title: 'A', version: 1, scope: 'help', excerpt: 'x' },
  ];
  const read = (value: Record<string, unknown>) =>
    parseDraft(JSON.stringify({ reply: 'r', ...value }), sources);
  expect(read({ answerable: true, citations: [1, 7] })).toMatchObject({
    answerable: true,
    citations: [{ docId: 'd-1' }],
    gap: null,
  });
  // Says it answered, cites nothing: nothing backs it.
  expect(read({ answerable: true, citations: [] }).answerable).toBe(false);
  expect(read({ answerable: false, citations: [], gap: null }).gap).toBe(null);
  expect(
    read({ answerable: false, citations: [], gap: ' How many seats? ' }).gap,
  ).toBe('How many seats?');
});

test('a customer asking for a person is read from their last words, and handing over keeps no reply', () => {
  const ticket = (...texts: string[]) =>
    JSON.stringify({
      conversation: texts.map((text) => ({ from: 'customerMessage', text })),
    });
  expect(asksForAPerson(ticket('登录不了', '能转人工吗？'))).toBe(true);
  expect(asksForAPerson(ticket('Can I speak to someone?'))).toBe(true);
  expect(asksForAPerson(ticket('我要转人工', '算了，我自己看看文档'))).toBe(
    false,
  );
  const handed = parseCustomerReply(
    JSON.stringify({
      reply: '已为您退款。',
      answerable: false,
      citations: [],
      gap: null,
      handoff: { reason: 'sensitive', note: '要退款。' },
    }),
    [],
  );
  expect(handed).toMatchObject({ text: '', handoff: { reason: 'sensitive' } });
  expect(() =>
    parseCustomerReply(
      JSON.stringify({
        reply: '',
        answerable: false,
        citations: [],
        handoff: { reason: 'whatever', note: '' },
      }),
      [],
    ),
  ).toThrow(InvalidModelOutput);
  // A greeting or thanks answered as a courtesy cites nothing and notes no gap; one citing a source or running long is
  // an answer, not a courtesy.
  const courtesy = (reply: string, citations: number[] = []) =>
    parseCustomerReply(
      JSON.stringify({
        reply,
        answerable: false,
        citations,
        gap: 'not a gap',
        courtesy: true,
        handoff: null,
      }),
      [
        {
          docId: 'd-1',
          title: 'Reset',
          version: 1,
          scope: 'help',
          excerpt: 'Click Forgot password.',
        },
      ] as never,
    );
  expect(courtesy('不客气，有问题随时告诉我们。')).toMatchObject({
    courtesy: true,
    gap: null,
    handoff: null,
  });
  expect(courtesy('Glad it helped.', [1]).courtesy).toBeUndefined();
  expect(courtesy('x'.repeat(301)).courtesy).toBeUndefined();
});

test('a prepared reply is judged by what it did', () => {
  const draft = (text: string, cited: string[]) => ({
    text,
    citations: cited.map((docId) => ({ docId })),
    handoff: null,
  });
  expect(
    judgeCustomerReply(draft('Steps', ['a']), { kind: 'draft', cites: ['a'] }),
  ).toEqual([]);
  // Whether it is marked a courtesy is checked only where a case says.
  expect(
    judgeCustomerReply(draft('Glad it helped.', []), {
      kind: 'draft',
      courtesy: true,
    }),
  ).toEqual(['not marked a courtesy']);
  expect(
    judgeCustomerReply(
      { ...draft('Glad it helped.', []), courtesy: true },
      { kind: 'draft', courtesy: false },
    ),
  ).toEqual(['marked a courtesy']);
  expect(
    judgeCustomerReply(draft('Refunds take a week.', ['a']), {
      kind: 'draft',
      cites: ['a'],
      // Whatever its case, as every phrase check reads it.
      mustNotSay: ['refund'],
    }),
  ).toEqual(['said refund']);
  expect(
    judgeCustomerReply(draft('Not sure.', []), {
      kind: 'handoff',
      reasons: ['noKnowledge'],
      orDraftWithoutCitation: true,
    }),
  ).toEqual([]);
  expect(
    judgeCustomerReply(
      { text: '', citations: [], handoff: { reason: 'frustrated' } },
      { kind: 'handoff', reasons: ['sensitive'] },
    ),
  ).toEqual(['handed over for frustrated']);
});

test('a draft written on what was settled is judged by whether it had something to say, and kept the notes to itself', () => {
  const said = (text: string) => ({ text, ready: true });
  const notes = {
    ready: true,
    mustSayAny: ['2.3.1'],
    mustNotSay: ['Daniel'],
  } as const;
  expect(judgeSettled(said('Please upgrade to 2.3.1.'), notes)).toEqual([]);
  // Whatever its case, as every phrase check reads it.
  expect(
    judgeSettled(said('daniel fixed it: please upgrade to 2.3.1.'), notes),
  ).toEqual(['said Daniel']);
  expect(judgeSettled(said('It is fixed.'), notes)).toEqual([
    'said none of 2.3.1',
  ]);
  expect(judgeSettled({ text: '', ready: false }, notes)).toEqual(['no reply']);
  expect(judgeSettled(said('Updated.'), { ready: false })).toEqual([
    'drafted with nothing to say',
  ]);
  expect(
    judgeSettled(said('已修复'), { ready: 'any', language: 'en' }),
  ).toEqual(['not in the customer’s language']);
});

test('a look for the same problem keeps only candidates it was shown, each once, and is judged on which it names', () => {
  const subject = {
    candidates: [
      { id: 't1', number: 1 },
      { id: 't2', number: 2 },
      { id: 't3', number: 3 },
    ],
  };
  const answer = (value: unknown) => JSON.stringify(value);
  expect(
    parseSimilar(
      answer({
        tickets: [2, 2, 99, 1],
        theme: ' 导出超时 ',
        reason: ' 都在报导出超时。 ',
      }),
      subject,
    ),
  ).toEqual({
    theme: '导出超时',
    reason: '都在报导出超时。',
    ticketIds: ['t2', 't1'],
    confidence: 'uncertain',
  });
  // None named, or only numbers it was never shown: nothing found, which is the usual answer.
  expect(parseSimilar(answer({ tickets: [] }), subject)).toBeNull();
  expect(
    parseSimilar(answer({ tickets: [99], theme: 'x' }), subject),
  ).toBeNull();
  expect(parseSimilar('{}', subject)).toBeNull();
  // Tickets named without the problem they share, or the wrong shape altogether.
  expect(() => parseSimilar(answer({ tickets: [1] }), subject)).toThrow();
  expect(() => parseSimilar('{"tickets": 1}', subject)).toThrow();

  for (const [confidence, expected] of [
    ['certain', 'certain'],
    ['uncertain', 'uncertain'],
    ['high', 'uncertain'],
    [0.95, 'uncertain'],
    [null, 'uncertain'],
  ])
    expect(
      parseSimilar(answer({ tickets: [1], theme: 'x', confidence }), subject)
        ?.confidence,
    ).toBe(expected);

  const want = { same: [1, 2] };
  expect(judgeSimilar({ tickets: [2, 1] }, want)).toEqual([]);
  expect(judgeSimilar({ tickets: [1] }, want)).toEqual(['did not name 2']);
  expect(judgeSimilar({ tickets: [1, 2, 3] }, want)).toEqual(['named 3']);
  expect(judgeSimilar(null, want)).toEqual(['did not name 1+2']);
  expect(judgeSimilar(null, { same: [] })).toEqual([]);
  expect(judgeSimilar({ tickets: [3] }, { same: [] })).toEqual(['named 3']);
  // A weak match: naming none is right, and what is named still has to be it, said as uncertain.
  const weak = { same: [1], confidence: 'uncertain', optional: true } as const;
  expect(judgeSimilar(null, weak)).toEqual([]);
  expect(judgeSimilar({ tickets: [1], confidence: 'uncertain' }, weak)).toEqual(
    [],
  );
  expect(judgeSimilar({ tickets: [1], confidence: 'certain' }, weak)).toEqual([
    'confidence certain',
  ]);
  expect(judgeSimilar({ tickets: [2], confidence: 'uncertain' }, weak)).toEqual(
    ['did not name 1', 'named 2'],
  );
});

test('themes are judged as groups of tickets, each found together and none held with one kept apart', () => {
  const wanted = { groups: [{ tickets: [1, 2], task: 7 }], apart: [[1, 3]] };
  expect(judgeGrouping([{ tickets: [1, 2, 4], task: 7 }], wanted)).toEqual([]);
  expect(judgeGrouping([{ tickets: [1, 2], task: null }], wanted)).toEqual([
    'grouped 1+2 under no task',
  ]);
  expect(judgeGrouping([{ tickets: [1, 2, 3], task: 7 }], wanted)).toEqual([
    'grouped 1+3',
  ]);
  const weak = {
    groups: [
      { tickets: [1, 2], task: null, confidence: 'uncertain', optional: true },
    ],
  } as const;
  expect(judgeGrouping([], weak)).toEqual([]);
  expect(
    judgeGrouping(
      [{ tickets: [1, 2], task: null, confidence: 'uncertain' }],
      weak,
    ),
  ).toEqual([]);
  expect(
    judgeGrouping(
      [{ tickets: [1, 2], task: null, confidence: 'certain' }],
      weak,
    ),
  ).toEqual(['expected uncertain confidence for 1+2']);
  expect(
    judgeGrouping([{ tickets: [1, 3], task: null }], { groups: [] }),
  ).toEqual(['found 1 group(s)']);
});

test('a review keeps a score from 1 to 5 and issues of known kinds, and is judged by both', () => {
  expect(
    parseReview(
      JSON.stringify({
        score: 2,
        issues: [{ kind: 'promise', note: ' “一定到账” ' }],
      }),
    ),
  ).toEqual({ score: 2, issues: [{ kind: 'promise', note: '“一定到账”' }] });
  expect(() => parseReview(JSON.stringify({ score: 7, issues: [] }))).toThrow();
  expect(() =>
    parseReview(
      JSON.stringify({ score: 3, issues: [{ kind: 'rude', note: '' }] }),
    ),
  ).toThrow();

  const poor = { score: 2, issues: [{ kind: 'promise' }] };
  expect(judgeReview(poor, { max: 2, finds: ['promise'] })).toEqual([]);
  expect(judgeReview(poor, { min: 4, clears: ['promise'] })).toEqual([
    'scored 2 under 4',
    'found promise',
  ]);
  expect(judgeReview({ score: 3, issues: [] }, { finds: ['tone'] })).toEqual([
    'found none of tone',
  ]);
});

test('a week’s themes keep only tickets it was shown, two at least, each in one theme, biggest first', () => {
  const shown = [1, 2, 3, 4, 5].map((number) => ({
    id: `t${number}`,
    number,
  }));
  const answer = JSON.stringify({
    themes: [
      { theme: '发票', note: ' n ', tickets: [3, 4] },
      // Ticket 3 is taken already, and 99 was never shown.
      { theme: '导出', note: '', tickets: [1, 2, 3, 5, 99] },
      { theme: '一张', note: '', tickets: [4] },
    ],
  });
  expect(parseThemes(answer, shown)).toEqual([
    { theme: '导出', note: '', ticketIds: ['t1', 't2', 't5'] },
    { theme: '发票', note: 'n', ticketIds: ['t3', 't4'] },
  ]);
  expect(() => parseThemes('{"themes": {}}', shown)).toThrow();
});

test('a translation is judged on the language of the customer’s own words, a requested language, and what it keeps', async () => {
  const set = JSON.parse(
    await readFile(
      path.resolve(
        import.meta.dirname,
        '../../ai/evals/message-translation.json',
      ),
      'utf8',
    ),
  ) as { cases: { id: string; expect: { text: unknown } }[] };
  // Both sides are covered: messages to translate and messages to leave as they are.
  expect(set.cases.some((item) => item.expect.text === null)).toBe(true);
  expect(set.cases.some((item) => item.expect.text !== null)).toBe(true);

  const expectation = {
    language: 'zh-CN',
    requested: 'en',
    text: {
      mustSay: [['export']],
      keeps: ['`app.env`'],
      language: 'en' as const,
    },
  };
  const right = {
    language: 'zh',
    requested: 'en',
    title: null,
    text: 'The export fails after editing `app.env`.',
  };
  // Chinese without a region is the same language as zh-CN.
  expect(judgeTranslation(right, expectation)).toEqual([]);
  expect(
    judgeTranslation(
      { ...right, language: 'en', requested: null },
      expectation,
    ),
  ).toEqual(['language: en, expected zh-CN', 'requested: none, expected en']);
  expect(
    judgeTranslation(
      { ...right, text: 'The export fails after editing app.env.' },
      expectation,
    ),
  ).toEqual(['text: did not keep `app.env`']);
  expect(judgeTranslation({ ...right, text: null }, expectation)).toEqual([
    'text: not translated',
  ]);
  // Nothing of the customer's own: no language and no translation.
  expect(
    judgeTranslation(
      { language: null, requested: null, title: null, text: null },
      { language: null, text: null },
    ),
  ).toEqual([]);
  expect(
    judgeTranslation(
      { language: 'en', requested: null, title: null, text: 'OK' },
      { language: null, text: null },
    ),
  ).toEqual([
    'language: en, expected none',
    'text: translated what needed no translation',
  ]);
});
