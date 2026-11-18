import {
  judgeTriage,
  judgeNextStep,
  judgeFollowUp,
  judgeText,
  judgeReplyDraft,
  type TriageEvalSet,
  type NextStepExpectation,
  type FollowUpExpectation,
  type TextExpectation,
  type ReplyDraftExpectation,
} from './eval.js';
import { triagePrompt, parseTriage } from './triage.js';
import {
  nextStepPrompt,
  nextStepRequest,
  parseNextStep,
  type NextStepState,
} from './next-step.js';
import { followUpRequest, parseFollowUp } from './follow-up.js';
import { evalLanguagesOf } from './eval-context.js';
import { defineEval } from './eval-runner.js';

import { parseSummary } from './summary.js';
import {
  summaryFixtureRequest,
  type SummaryFixture,
} from './summary-fixture.js';

import { draftRequest, type DraftSource } from './draft.js';

import { createAuthorization } from '@nocobase/authorization/core';

import { ASSISTANT_SCOPE } from './assistant.js';

import type { EvalLanguages } from './eval-context.js';

export const summaryEval = defineEval<{
  languages: EvalLanguages;
  cases: (SummaryFixture & { id: string; expect: TextExpectation })[];
}>({
  file: 'ticket-summary.json',
  skill: 'ticket-summary',
  capability: 'summary',
  prepare:
    async ({ skill }) =>
    async (item) => ({
      request: await summaryFixtureRequest(skill.text, item),
      judge: (text) => judgeText(parseSummary(text).text, item.expect),
    }),
});
export const replyDraftEval = defineEval<{
  languages: EvalLanguages;
  cases: {
    id: string;
    ticket: Record<string, unknown>;
    sources: DraftSource[];
    expect: ReplyDraftExpectation;
  }[];
}>({
  file: 'reply-draft.json',
  skill: 'reply-draft',
  capability: 'draft',
  prepare:
    async ({ skill }) =>
    async (item) => ({
      request: draftRequest(
        skill.text,
        JSON.stringify(item.ticket),
        item.sources,
      ),
      judge: (text) => judgeReplyDraft(text, item.sources, item.expect),
    }),
});
export const assistantEval = defineEval<{
  languages: EvalLanguages;
  cases: {
    id: string;
    instruction: string;
    toolResults: Record<string, unknown>;
    expect: TextExpectation;
  }[];
}>({
  file: 'ticket-assistant.json',
  skill: 'ticket-assistant',
  prepare: async ({ agents }) => {
    // Resolve the registered product prompt, including its invariant rules. The synthetic identity has no grants;
    // only scope configuration is read, and none of its tools are bound or executed.
    const configuration = await agents.onlineAgent.configurator.resolve(
      {
        user: { id: 'eval' },
        authorization: createAuthorization({ plugins: [] }).for({
          principal: { type: 'user', id: 'eval' },
        }),
        credentials: null,
      },
      { scope: [ASSISTANT_SCOPE] },
    );
    return async (item) => ({
      request: {
        system: configuration.systemPrompt,
        prompt: JSON.stringify({
          instruction: item.instruction,
          toolResults: item.toolResults,
        }),
      },
      judge: (text) => judgeText(text, item.expect),
    });
  },
});

export const triageEval = defineEval<TriageEvalSet>({
  file: 'ticket-triage.json',
  skill: 'ticket-triage',
  capability: 'triage',
  prepare:
    async ({ skill, set }) =>
    async (item) => ({
      request: triagePrompt(skill.text, set.tags, {
        title: item.title,
        description: item.description,
        messages: item.messages ?? [],
        ...(!item.priority
          ? {}
          : item.impact
            ? { priority: item.priority, impact: item.impact }
            : item.chosen
              ? { priority: item.priority, chosen: true as const }
              : {}),
      }),
      // The model's own answer, before the code holds it to what somebody chose: whether the skill is followed is
      // what is measured here.
      judge: (text) =>
        judgeTriage(
          parseTriage(
            text,
            set.tags.map((tag) => tag.id),
          ),
          item.expect,
        ),
    }),
});
export const nextStepEval = defineEval<{
  languages: EvalLanguages;
  cases: { id: string; state: NextStepState; expect: NextStepExpectation }[];
}>({
  file: 'next-step.json',
  skill: 'next-step',
  capability: 'nextStep',
  prepare:
    async ({ skill }) =>
    async (item) => {
      const subject = nextStepPrompt(item.state);
      return {
        request: nextStepRequest(skill.text, subject),
        judge: (text) =>
          judgeNextStep(parseNextStep(text, subject), item.expect),
      };
    },
});
export const followUpEval = defineEval<{
  languages: EvalLanguages;
  cases: {
    id: string;
    customerLanguage: string;
    conversation: string[];
    task: Record<string, unknown>;
    expect: FollowUpExpectation;
  }[];
}>({
  file: 'follow-up.json',
  skill: 'follow-up',
  capability: 'followUp',
  prepare: async ({ skill, set }) => {
    for (const item of set.cases)
      evalLanguagesOf({
        languages: {
          ...set.languages,
          customerLanguage: item.customerLanguage,
        },
      });
    return async (item) => ({
      request: followUpRequest(skill.text, {
        ticket: JSON.stringify({
          title: item.conversation[0].slice(0, 40),
          description: null,
          conversation: item.conversation.map((text) => ({
            from: 'customerMessage',
            text,
          })),
        }),
        task: JSON.stringify(item.task),
      }),
      customerLanguage: item.customerLanguage,
      judge: (text) =>
        judgeFollowUp(parseFollowUp(text, { taskId: item.id }), item.expect),
    });
  },
});
