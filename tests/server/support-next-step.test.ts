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
        tasks: [
          { number: 7, title: '修复', status: 'todo' },
          { number: 8, title: '旧的', status: 'done' },
        ],
        approvals: [{ item: '退款', status: 'pending' }],
      }),
    );
    // Triage sets tags and priority itself: there is nothing of it left to propose.
    expect(busy.offered).not.toContain('triage');
    expect(busy.offered).toContain('followTask');
    expect(busy.offered).not.toContain('approval');
    expect(busy.openTasks).toEqual([7]);
    expect(JSON.parse(busy.prompt)).not.toHaveProperty('approvalItems');
    expect(JSON.parse(nextStepPrompt(state()).prompt)).toHaveProperty(
      'approvalItems',
    );
  });

  it('offers no task of the ticket’s own while other customers’ same problem waits on its owner', () => {
    const subject = nextStepPrompt(
      state({
        sameProblem: [
          {
            theme: '报表导出超时',
            reason: '两家客户都在报导出时转圈后失败。',
            tickets: 1,
            tasks: [{ number: 10, title: '排查导出超时', open: true }],
          },
        ],
      }),
    );
    expect(subject.offered).not.toContain('newTask');
    expect(subject.offered).toContain('reply');
    // The model reads what the owner is asked, with the task that covers it.
    expect(JSON.parse(subject.prompt).sameProblem).toMatchObject([
      { theme: '报表导出超时', tasks: [{ number: 10 }] },
    ]);
    expect(
      parseNextStep(
        JSON.stringify({
          summary: '另一家客户也在报，任务 #10 在跟进。',
          actions: [
            { kind: 'newTask', reason: '不该出现', title: '排查导出超时' },
            { kind: 'wait', reason: '等任务 #10 修复' },
          ],
        }),
        subject,
      ).actions,
    ).toEqual([{ kind: 'wait', reason: '等任务 #10 修复' }]);
  });

  it('still offers a task of the ticket’s own when the others reporting the problem have none', () => {
    // Nobody has a task for it yet: someone has to make one, and the others can then be linked to it.
    const subject = nextStepPrompt(
      state({
        sameProblem: [
          {
            theme: '报表导出超时',
            reason: '两家客户都在报导出时转圈后失败。',
            tickets: 1,
            tasks: [],
          },
        ],
      }),
    );
    expect(subject.offered).toContain('newTask');
  });

  it('offers a finished ticket nothing to do, and keeps none of what is proposed for it', () => {
    const subject = nextStepPrompt(state({ done: true }));
    expect(subject.offered).toEqual([]);
    expect(
      parseNextStep(
        JSON.stringify({
          summary: '已修复，工单已结束。',
          actions: [{ kind: 'reply', reason: '不该出现' }],
        }),
        subject,
      ),
    ).toEqual({ summary: '已修复，工单已结束。', actions: [] });
  });

  it('keeps only offered actions, once each, with what each needs, three at most', () => {
    const subject = nextStepPrompt(
      state({ tasks: [{ number: 7, title: '修复', status: 'todo' }] }),
    );
    const answer = JSON.stringify({
      summary: '导入失败，缺日志。',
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
    const parsed = parseNextStep(answer, subject);
    // Where the ticket stands comes in the same answer as what to do.
    expect(parsed.summary).toBe('导入失败，缺日志。');
    expect(parsed.actions).toEqual([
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

  it('may propose nothing, and refuses an answer of the wrong shape or without where the ticket stands', () => {
    const subject = nextStepPrompt(state());
    expect(
      parseNextStep('{"summary": "等客户回复。", "actions": []}', subject),
    ).toEqual({ summary: '等客户回复。', actions: [] });
    expect(
      parseNextStep('{"summary": "等客户回复。"}', subject).actions,
    ).toEqual([]);
    expect(() => parseNextStep('{"actions": []}', subject)).toThrow();
    expect(() =>
      parseNextStep('{"summary": "", "actions": []}', subject),
    ).toThrow();
    expect(() => parseNextStep('{"steps": 3}', subject)).toThrow();
  });
});
