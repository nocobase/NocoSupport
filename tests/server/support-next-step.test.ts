import { describe, expect, it } from 'vitest';

import { judgeNextStep } from '../../server/providers/support-agents/eval.js';
import {
  nextStepPrompt,
  type NextStepState,
  parseNextStep,
} from '../../server/providers/support-agents/next-step.js';
import { withoutNextSteps } from '../../server/providers/support-agents/investigation.js';

const state = (overrides: Partial<NextStepState> = {}): NextStepState => ({
  ticket: { title: '导入失败', status: '新建' },
  conversation: [],
  tasks: [],
  approvals: [],
  replyDraftWaiting: false,
  ...overrides,
});

describe('next step', () => {
  it('reads the ticket as it stands, offering no list of actions to choose from', () => {
    const prompt = JSON.parse(
      nextStepPrompt(
        state({ tasks: [{ number: 7, title: '修复', status: 'todo' }] }),
      ).prompt,
    ) as Record<string, unknown>;
    expect(prompt.tasks).toEqual([
      { number: 7, title: '修复', status: 'todo' },
    ]);
    expect(prompt).not.toHaveProperty('actions');
    expect(prompt).not.toHaveProperty('approvalItems');
  });

  it('keeps the summary alone, the next step said in it, and refuses one without where the ticket stands', () => {
    // Actions a model still sends are not kept: the next step is the summary's last sentence.
    expect(
      parseNextStep(
        JSON.stringify({
          summary: '导入失败，缺日志。下一步：请客户发执行记录截图。',
          actions: [{ kind: 'askInfo', reason: '缺日志' }],
        }),
      ),
    ).toEqual({ summary: '导入失败，缺日志。下一步：请客户发执行记录截图。' });
    expect(() => parseNextStep('{"actions": []}')).toThrow();
    expect(() => parseNextStep('{"summary": ""}')).toThrow();
    expect(() => parseNextStep('{"steps": 3}')).toThrow();
  });

  it('reads an outdated investigation without the next steps it suggested then', () => {
    const note =
      '### 结论与状态\n原因未明。\n\n### 已做的工作\n暂无。\n\n### 建议下一步\n1. 请客户提供版本号。';
    expect(withoutNextSteps(note)).toBe(
      '### 结论与状态\n原因未明。\n\n### 已做的工作\n暂无。',
    );
    expect(
      withoutNextSteps(
        '### Conclusion and status\nKnown.\n\n### Suggested next steps\n1. Ask.',
      ),
    ).toBe('### Conclusion and status\nKnown.');
    expect(withoutNextSteps('A note without headings.')).toBe(
      'A note without headings.',
    );
  });

  it('takes the next step off a finished ticket’s summary', () => {
    const answer = (summary: string) => JSON.stringify({ summary });
    expect(
      parseNextStep(
        answer('改回官方地址后通知已恢复，工单已解决。下一步：无需操作。'),
        {
          done: true,
        },
      ),
    ).toEqual({ summary: '改回官方地址后通知已恢复，工单已解决。' });
    expect(
      parseNextStep(
        answer('Restored after the restart. Next: nothing to do.'),
        {
          done: true,
        },
      ),
    ).toEqual({ summary: 'Restored after the restart.' });
    // An open ticket keeps it, and a summary that is nothing but a step is kept rather than emptied.
    expect(parseNextStep(answer('缺日志。下一步：请客户发截图。'))).toEqual({
      summary: '缺日志。下一步：请客户发截图。',
    });
    // A Chinese summary's step is found by "下一步：", whichever label it was written with; Japanese keeps "Next:".
    expect(parseNextStep(answer('缺日志。Next: 请客户发截图。'))).toEqual({
      summary: '缺日志。下一步：请客户发截图。',
    });
    expect(parseNextStep(answer('ログが必要です。Next: 確認する。'))).toEqual({
      summary: 'ログが必要です。Next: 確認する。',
    });
    expect(parseNextStep(answer('下一步：关闭。'), { done: true })).toEqual({
      summary: '下一步：关闭。',
    });
  });

  it('judges the next step from the summary’s last sentence, and a finished ticket by having none', () => {
    const summary =
      'The export fails with E701. Waiting on the customer. Next: wait two days, then follow up.';
    expect(
      judgeNextStep(
        { summary },
        {
          next: { mustSay: [['follow up']], mustNotSay: ['close the ticket'] },
        },
      ),
    ).toEqual([]);
    // What the summary says before its next step does not count as the next step.
    expect(
      judgeNextStep(
        { summary: 'Close the ticket was asked. Next: reply.' },
        { next: { mustNotSay: ['close the ticket'] } },
      ),
    ).toEqual([]);
    expect(
      judgeNextStep({ summary: 'Waiting on the customer.' }, { next: {} }),
    ).toEqual(['no next step']);
    expect(
      judgeNextStep(
        { summary: '已升级后正常。下一步：关单。' },
        { none: true },
      ),
    ).toEqual(['gave a next step']);
  });
});
