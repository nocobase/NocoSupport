import { describe, expect, it } from 'vitest';

import { judgeNextStep } from '../../server/providers/support-agents/eval.js';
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
