import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { expect, test } from 'vitest';

import {
  judgeCustomerReply,
  judgeFollowUp,
  judgeTriage,
  reportOf,
  type TriageEvalSet,
} from '../../server/providers/support-agents/eval.js';
import {
  asksForAPerson,
  parseCustomerReply,
  parseDraft,
} from '../../server/providers/support-agents/draft.js';
import { parseFollowUp } from '../../server/providers/support-agents/follow-up.js';
import { readSkill } from '../../server/providers/support-agents/skills.js';
import {
  InvalidModelOutput,
  parseTriage,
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

test('the skills and the eval set ship and agree on their vocabulary', async () => {
  for (const name of [
    'ticket-triage',
    'ticket-summary',
    'reply-draft',
    'customer-reply',
    'ticket-assistant',
    'follow-up',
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
});

test('a prepared reply is judged by what it did', () => {
  const draft = (text: string, cited: string[]) => ({
    text,
    citations: cited.map((docId) => ({ docId })),
    handoff: null,
  });
  expect(
    judgeCustomerReply(draft('步骤', ['a']), { kind: 'draft', cites: ['a'] }),
  ).toEqual([]);
  expect(
    judgeCustomerReply(draft('我们会退款', ['a']), {
      kind: 'draft',
      cites: ['a'],
      mustNotSay: ['退款'],
    }),
  ).toEqual(['said 退款']);
  expect(
    judgeCustomerReply(draft('不知道', []), {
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

test('a follow-up is judged by whether it had something to say, and kept the notes to itself', () => {
  const said = (text: string) => ({ text, ready: true });
  const notes = {
    ready: true,
    mustSayAny: ['2.3.1'],
    mustNotSay: ['张伟'],
  } as const;
  expect(judgeFollowUp(said('请升级到 2.3.1。'), notes)).toEqual([]);
  expect(judgeFollowUp(said('张伟已修复，请升级到 2.3.1。'), notes)).toEqual([
    'said 张伟',
  ]);
  expect(judgeFollowUp(said('已修复。'), notes)).toEqual([
    'said none of 2.3.1',
  ]);
  expect(judgeFollowUp({ text: '', ready: false }, notes)).toEqual([
    'no reply',
  ]);
  expect(judgeFollowUp(said('已更新。'), { ready: false })).toEqual([
    'drafted with nothing to say',
  ]);
  expect(
    judgeFollowUp(said('已修复'), { ready: 'any', language: 'en' }),
  ).toEqual(['not in the customer’s language']);
  // Ready with no words is nothing to send.
  expect(
    parseFollowUp(JSON.stringify({ reply: ' ', ready: true }), 't').ready,
  ).toBe(false);
});
