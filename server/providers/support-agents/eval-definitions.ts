import {
  judgeTriage,
  judgeNextStep,
  judgeSettled,
  judgeText,
  judgeReplyDraft,
  type TriageEvalSet,
  type NextStepExpectation,
  type SettledExpectation,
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
import { evalLanguagesOf } from './eval-context.js';
import { defineEval } from './eval-runner.js';

import { draftRequest, parseDraft, type DraftSource } from './draft.js';

import { createAuthorization } from '@nocobase/authorization/core';

import { ASSISTANT_SCOPE } from './assistant.js';

import type { EvalLanguages } from './eval-context.js';

/**
 * A draft a colleague asked for, judged on what it states, cites and admits it cannot answer; or, with `settled`, a
 * draft written on a task done or an approval decided, judged on what it tells the customer of it (`SettledExpectation`),
 * which was an eval set of its own, `follow-up`, until a draft took that work.
 */
type ReplyDraftCase = {
  id: string;
  ticket: Record<string, unknown>;
  sources: DraftSource[];
  /** The customer's language where a case tests another than the set's. */
  customerLanguage?: string;
} & (
  | { settled?: undefined; expect: ReplyDraftExpectation }
  | { settled: Record<string, unknown>; expect: SettledExpectation }
);

export const replyDraftEval = defineEval<{
  languages?: EvalLanguages;
  cases: ReplyDraftCase[];
}>({
  file: 'reply-draft.json',
  skill: 'reply-draft',
  capability: 'draft',
  prepare: async ({ skill, set }) => {
    for (const item of set.cases)
      if (item.customerLanguage)
        evalLanguagesOf({
          languages: {
            ...evalLanguagesOf(set),
            customerLanguage: item.customerLanguage,
          },
        });
    return async (item) => ({
      request: draftRequest(
        skill.text,
        JSON.stringify(item.ticket),
        item.sources,
        undefined,
        item.settled ? JSON.stringify(item.settled) : undefined,
      ),
      customerLanguage: item.customerLanguage,
      judge: (text) => {
        if (!item.settled)
          return judgeReplyDraft(text, item.sources, item.expect);
        // As the service reads it: a draft with no words is none.
        const reply = parseDraft(text, item.sources).text;
        return judgeSettled(
          { text: reply, ready: reply.length > 0 },
          item.expect,
        );
      },
    });
  },
});
export const assistantEval = defineEval<{
  languages?: EvalLanguages;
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
  languages?: EvalLanguages;
  cases: { id: string; state: NextStepState; expect: NextStepExpectation }[];
}>({
  file: 'ticket-brief.json',
  skill: 'ticket-brief',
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
