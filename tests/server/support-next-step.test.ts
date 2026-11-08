import { describe, expect, it } from 'vitest';

import {
  nextStepPrompt,
  type NextStepState,
  parseNextStep,
} from '../../server/providers/support-agents/next-step.js';

const state = (overrides: Partial<NextStepState> = {}): NextStepState => ({
  ticket: { title: '导入失败', status: '新建' },
  conversation: [],
  tasks: [],
  approvals: [],
  triageUndecided: false,
  replyDraftWaiting: false,
  ...overrides,
});

describe('next step', () => {
  it('offers only what can apply to the ticket as it stands', () => {
    expect(nextStepPrompt(state()).offered).toEqual([
      'reply',
      'askInfo',
      'note',
      'newTask',
      'approval',
      'resolve',
      'wait',
    ]);
    const busy = nextStepPrompt(
      state({
        triageUndecided: true,
        tasks: [
          { number: 7, title: '修复', status: 'todo' },
          { number: 8, title: '旧的', status: 'done' },
        ],
        approvals: [{ item: '退款', status: 'pending' }],
      }),
    );
    expect(busy.offered).toContain('triage');
    expect(busy.offered).toContain('followTask');
    expect(busy.offered).not.toContain('approval');
    expect(busy.openTasks).toEqual([7]);
    expect(JSON.parse(busy.prompt)).not.toHaveProperty('approvalItems');
    expect(JSON.parse(nextStepPrompt(state()).prompt)).toHaveProperty(
      'approvalItems',
    );
  });

  it('keeps only offered actions, once each, with what each needs, three at most', () => {
    const subject = nextStepPrompt(
      state({ tasks: [{ number: 7, title: '修复', status: 'todo' }] }),
    );
    const answer = JSON.stringify({
      actions: [
        { kind: 'deleteTicket', reason: '不在清单里' },
        { kind: 'triage', reason: '没有提供分诊' },
        { kind: 'askInfo', reason: '缺日志' },
        { kind: 'askInfo', reason: '要日志', text: '请发一下执行记录截图。' },
        { kind: 'askInfo', reason: '重复的', text: '再问一次' },
        { kind: 'approval', reason: '退款', item: '退款' },
        { kind: 'followTask', reason: '等研发', number: 99 },
        { kind: 'newTask', reason: '要研发改', title: '修复分片合并超时' },
        { kind: 'resolve', reason: '超过三条' },
      ],
    });
    expect(parseNextStep(answer, subject).actions).toEqual([
      {
        kind: 'askInfo',
        reason: '要日志',
        text: '请发一下执行记录截图。',
      },
      // A task it named that is not open falls back to the open one.
      { kind: 'followTask', reason: '等研发', number: 7 },
      { kind: 'newTask', reason: '要研发改', title: '修复分片合并超时' },
    ]);
  });

  it('may propose nothing, and refuses an answer of the wrong shape', () => {
    const subject = nextStepPrompt(state());
    expect(parseNextStep('{"actions": []}', subject).actions).toEqual([]);
    expect(() => parseNextStep('{"steps": 3}', subject)).toThrow();
  });
});
