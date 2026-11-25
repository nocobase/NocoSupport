import type { AppUIMessage } from '@nocobase/app-plugin-agents/server/online-agent';
import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import type { DatabaseManager } from '@nocobase/db';
import { describe, expect, it, vi } from 'vitest';
import {
  findSources,
  parseDraft,
  withoutSourceMarks,
} from '../../server/providers/support-agents/draft.js';
import { assistantExecutionOf } from '../../server/routes/support/agent-process.js';
import {
  projectTrace,
  traceRead,
  type AgentTrace,
  type TraceStep,
} from '../../server/support/agent-trace.js';

function history(parts: unknown[], outcome?: string): AppUIMessage[] {
  return [
    {
      id: 'question',
      role: 'user',
      metadata: {
        conversationId: 'session',
        createdAt: '2026-11-16T00:00:00Z',
        revision: 1,
      },
      parts: [{ type: 'text', text: 'private question' }],
    },
    {
      id: 'answer',
      role: 'assistant',
      metadata: {
        conversationId: 'session',
        createdAt: '2026-11-16T00:00:01Z',
        revision: 1,
        executionId: 'execution',
        sourceUserMessageId: 'question',
      },
      parts: [
        ...parts,
        ...(outcome
          ? [{ type: 'data-notice', data: { type: outcome, title: outcome } }]
          : []),
      ],
    },
  ] as AppUIMessage[];
}

describe('assistant saved execution projection', () => {
  it('shows a plain answer only after persisted completion and finalization', () => {
    const saved = history([{ type: 'text', text: 'answer' }], 'completed');
    expect(assistantExecutionOf(saved, 'execution', true)).toMatchObject({
      status: 'running',
      answer: null,
    });
    expect(assistantExecutionOf(saved, 'execution', false)).toMatchObject({
      status: 'completed',
      question: 'private question',
      answer: 'answer',
      steps: [],
    });
    expect(assistantExecutionOf(saved, 'elsewhere', false)).toBeNull();
  });
  it('keeps only the answer, not what the model said before its tool calls', () => {
    const saved = history(
      [
        { type: 'text', text: "I'll read the ticket first." },
        {
          type: 'tool-support_get_ticket',
          state: 'output-available',
          toolCallId: '1',
          input: {},
          output: { refs: [] },
        },
        { type: 'text', text: '客户要先停服务再恢复。' },
      ],
      'completed',
    );
    expect(assistantExecutionOf(saved, 'execution', false)?.answer).toBe(
      '客户要先停服务再恢复。',
    );
  });
  it.each(['failed', 'cancelled'])(
    'keeps the %s outcome and prior steps without a partial answer',
    (outcome) => {
      const saved = history(
        [
          { type: 'text', text: 'partial' },
          {
            type: 'tool-support_read_article',
            state: 'output-error',
            toolCallId: '1',
            input: { docId: 'doc' },
          },
        ],
        outcome,
      );
      expect(assistantExecutionOf(saved, 'execution', false)).toMatchObject({
        status: outcome,
        answer: null,
        steps: [{ seq: 1, status: 'failed' }],
      });
    },
  );
  it('retains thirty ordered tool calls and tool-level failures', () => {
    const saved = history(
      Array.from({ length: 30 }, (_, i) => ({
        type: 'tool-support_search_knowledge',
        state: 'output-available',
        toolCallId: String(i),
        input: { q: 'private search' },
        output: {
          refs: [{ type: 'doc', id: 'doc' }],
          ...(i === 15 ? { error: 'NOT_ALLOWED' } : {}),
        },
      })),
      'completed',
    );
    const result = assistantExecutionOf(saved, 'execution', false)!;
    expect(result.steps.map((step) => step.seq)).toEqual(
      Array.from({ length: 30 }, (_, i) => i + 1),
    );
    expect(result.steps[15].status).toBe('failed');
    expect(result.steps.at(-1)?.refs).toEqual([{ type: 'doc', id: 'doc' }]);
  });
  it('lists each article of a step once, the one a read names first', () => {
    const saved = history(
      [
        {
          type: 'tool-support_search_knowledge',
          state: 'output-available',
          toolCallId: 'search',
          input: { q: 'backup' },
          // Two passages of one article, and another article.
          output: {
            refs: [
              { type: 'doc', id: 'backup' },
              { type: 'doc', id: 'upgrade' },
              { type: 'doc', id: 'backup' },
            ],
          },
        },
        {
          type: 'tool-support_read_article',
          state: 'output-available',
          toolCallId: 'read',
          input: { docId: 'backup' },
          output: { refs: [{ type: 'doc', id: 'backup' }] },
        },
      ],
      'completed',
    );
    const result = assistantExecutionOf(saved, 'execution', false)!;
    expect(result.steps.map((step) => step.refs)).toEqual([
      [
        { type: 'doc', id: 'backup' },
        { type: 'doc', id: 'upgrade' },
      ],
      [{ type: 'doc', id: 'backup' }],
    ]);
  });
  it('keeps a saved previous turn complete before a newer assistant snapshot exists', () => {
    const saved = history([{ type: 'text', text: 'previous' }], 'completed');
    saved.push({ ...saved[0], id: 'new-question' });
    expect(assistantExecutionOf(saved, 'execution', true)?.status).toBe(
      'completed',
    );
  });
  it('keeps a previous completed answer completed while a newer turn runs', () => {
    const saved = history([{ type: 'text', text: 'previous' }], 'completed');
    saved.push({
      ...saved[1],
      id: 'new-answer',
      metadata: { ...saved[1].metadata!, executionId: 'new-execution' },
      parts: [],
    });
    expect(assistantExecutionOf(saved, 'execution', true)?.status).toBe(
      'completed',
    );
  });
});

it('deduplicates article checks, limits concurrency to four and rechecks revoked access on every read', async () => {
  let active = 0;
  let peak = 0;
  let revoked = false;
  const get = vi.fn(async (viewer: unknown, id: string) => {
    expect(viewer).toEqual({ userId: 'viewer' });
    active++;
    peak = Math.max(peak, active);
    await Promise.resolve();
    active--;
    if (revoked || id === 'hidden') throw new Error('private error text');
    return {
      title: `visible ${id}`,
      content: 'article text',
      archivedAt: null,
    };
  });
  const steps: TraceStep[] = Array.from({ length: 30 }, (_, i) => ({
    seq: i + 1,
    tool: 'search',
    status: 'completed',
    input: { q: 'private query' },
    refs: [
      { type: 'doc', id: String(i % 8) },
      { type: 'doc', id: 'hidden' },
    ],
  }));
  const knowledge = { docs: { get } } as unknown as Knowledge;
  const project = (shared: boolean) =>
    projectTrace(
      {} as DatabaseManager,
      knowledge,
      {} as AuthorizationContext,
      'viewer',
      'ticket',
      steps,
      shared,
    );
  const visible = await project(false);
  expect(get).toHaveBeenCalledTimes(9);
  expect(peak).toBe(4);
  expect(visible).toHaveLength(30);
  expect(visible[0].hidden).toBe(1);
  expect(JSON.stringify(visible)).not.toContain('private error text');
  expect(visible[0].input).toEqual({ q: 'private query' });
  revoked = true;
  get.mockClear();
  const hidden = await project(true);
  expect(get).toHaveBeenCalledTimes(9);
  expect(
    hidden.every(
      (step) =>
        step.hidden === 2 && step.refs.length === 0 && !('input' in step),
    ),
  ).toBe(true);
  expect(JSON.stringify(hidden)).not.toContain('visible');
  expect(JSON.stringify(hidden)).not.toContain('private query');
});

it('knowledge-search failure observation exposes a controlled code and rethrows the original error', async () => {
  const error = Object.assign(new Error('private response body'), {
    code: 'https://private.example.test/token',
  });
  const failed = vi.fn();
  const completed = vi.fn();
  const start = vi.fn(() => ({ failed, completed }));
  const knowledge = {
    docs: { searchMany: vi.fn().mockRejectedValue(error) },
  } as unknown as Knowledge;
  await expect(
    findSources(knowledge, { userId: 'viewer' }, ['lookup'], undefined, start),
  ).rejects.toBe(error);
  expect(start).toHaveBeenCalledWith('lookup');
  expect(failed).toHaveBeenCalledWith('unknown');
  expect(completed).not.toHaveBeenCalled();
});

it('gives a draft every passage of an article its searches matched, once each, where it kept only the first', async () => {
  const hit = (docId: string, excerpt: string) => ({
    docId,
    title: docId,
    version: 1,
    scope: 'help',
    excerpt,
  });
  const knowledge = {
    docs: {
      searchMany: vi
        .fn()
        // The article's opening, then the passage that answers, then the same passage again from another term.
        .mockResolvedValueOnce([
          hit('support-ends', 'The licence never expires.'),
          hit('support-ends', 'After it ends: no new versions.'),
          hit('other', 'Pricing.'),
        ])
        .mockResolvedValueOnce([
          hit('support-ends', 'After it ends: no new versions.'),
        ]),
      // Neither can be read whole here, so their excerpts stay.
      get: vi.fn().mockRejectedValue(new Error('gone')),
    },
  } as unknown as Knowledge;
  const sources = await findSources(knowledge, { userId: 'viewer' }, [
    'support',
    'ends',
  ]);
  expect(sources.map((source) => [source.docId, source.excerpt])).toEqual([
    [
      'support-ends',
      'The licence never expires.\n\nAfter it ends: no new versions.',
    ],
    ['other', 'Pricing.'],
  ]);
});

it('gives the whole of a short document found, since a search answers with a few words around a match', async () => {
  const article =
    'The licence never expires.\n\n## After it ends\n\n- No new versions.';
  const knowledge = {
    docs: {
      searchMany: vi.fn().mockResolvedValue([
        {
          docId: 'short',
          title: 'Short',
          version: 2,
          scope: 'help',
          excerpt: '…never expires…',
        },
        {
          docId: 'moved',
          title: 'Moved',
          version: 1,
          scope: 'help',
          excerpt: '…moved…',
        },
        {
          docId: 'long',
          title: 'Long',
          version: 1,
          scope: 'help',
          excerpt: '…long…',
        },
      ]),
      get: vi.fn(async (_reader: unknown, docId: string) =>
        docId === 'short'
          ? { version: 2, content: article }
          : docId === 'moved'
            ? { version: 2, content: 'A later version.' }
            : { version: 1, content: 'x'.repeat(5000) },
      ),
    },
  } as unknown as Knowledge;
  const sources = await findSources(knowledge, { userId: 'viewer' }, ['ends']);
  expect(sources.map((source) => [source.docId, source.excerpt])).toEqual([
    ['short', article],
    // Another version than the one found, and one too long, keep what the search answered.
    ['moved', '…moved…'],
    ['long', '…long…'],
  ]);
});

it('takes the marks a model writes for its sources out of a reply, which a customer would read as stray numbers', () => {
  expect(
    withoutSourceMarks(
      '授权永久有效【1】。企业版为优先支持 [2]。详见模板打印（来源 3）和插件 (source 1, 2)。',
    ),
  ).toBe('授权永久有效。企业版为优先支持。详见模板打印和插件。');
  // A link keeps its text, and a number in a sentence is not a mark.
  expect(withoutSourceMarks('See [the guide](https://x.test/1), step 2.')).toBe(
    'See [the guide](https://x.test/1), step 2.',
  );
  // The parsed draft has none, while what it cites stays in its list.
  const source = {
    docId: 'a',
    title: 'A',
    version: 1,
    scope: 'help',
    excerpt: 'x',
  };
  expect(
    parseDraft(
      JSON.stringify({
        reply: 'It never expires【1】.',
        answerable: true,
        citations: [1],
        gap: null,
      }),
      [source],
    ),
  ).toMatchObject({
    text: 'It never expires.',
    citations: [{ docId: 'a' }],
  });
});

it('records a queued run step with each record once', () => {
  const trace: AgentTrace = {
    instruction: { settingVersion: 1, backgroundIncluded: false },
    steps: [],
  };
  const step = traceRead(trace, 'searchKnowledge', [
    { type: 'doc', id: 'backup' },
    { type: 'doc', id: 'backup' },
    { type: 'entry', id: 'e1' },
    { type: 'entry', id: 'e1' },
  ]);
  expect(step.refs).toEqual([
    { type: 'doc', id: 'backup' },
    { type: 'entry', id: 'e1' },
  ]);
  expect(trace.instruction).toMatchObject({
    readFrom: 'e1',
    readUpTo: 'e1',
    entryCount: 1,
  });
});
