import { describe, expect, it } from 'vitest';
import { answerText } from '../../server/support/assistant-answer.js';

const tool = { type: 'tool-support_search_knowledge' };

describe('an assistant answer', () => {
  it('is the text after the last tool call, without what the model said as it worked', () => {
    expect(
      answerText([
        { type: 'text', text: "I'll read the ticket first." },
        { type: 'tool-support_get_ticket' },
        { type: 'text', text: 'Let me search the knowledge base.' },
        tool,
        { type: 'step-start' },
        { type: 'text', text: '有，' },
        { type: 'text', text: '主要是一篇。' },
      ]),
    ).toBe('有，主要是一篇。');
  });
  it('is all its text when it called no tool', () => {
    expect(
      answerText([
        { type: 'text', text: '客户无法' },
        { type: 'text', text: '登录。' },
      ]),
    ).toBe('客户无法登录。');
  });
  it('is the text before a last tool call that nothing follows only when the turn completed, as when it answers and then writes a note', () => {
    const parts = [
      tool,
      { type: 'text', text: '结论：要先停服务。' },
      { type: 'dynamic-tool' },
      { type: 'text', text: '  ' },
    ];
    expect(
      answerText([
        ...parts,
        { type: 'data-turn', data: { outcome: 'completed' } },
      ]),
    ).toBe('结论：要先停服务。');
  });
  it('is nothing in a turn stopped or still running before it answered', () => {
    const parts = [
      { type: 'text', text: "I'll search the knowledge base first." },
      tool,
    ];
    expect(answerText(parts)).toBe('');
    expect(
      answerText([
        ...parts,
        { type: 'data-turn', data: { outcome: 'cancelled' } },
      ]),
    ).toBe('');
  });
  it('is empty when there is no text', () => {
    expect(answerText([tool])).toBe('');
  });
});
