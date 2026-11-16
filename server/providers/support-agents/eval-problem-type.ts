import { defineEval } from './eval-runner.js';
import type { EvalLanguages } from './eval-context.js';
import { parseTriage, triagePrompt } from './triage.js';
import type { PROBLEM_TYPES } from '../../support/ai-values.js';

/** Additional classification coverage; the original six sets and their judges remain unchanged. */
export const problemTypeEval = defineEval<{
  languages: EvalLanguages;
  cases: {
    id: string;
    title: string;
    description: string;
    expect: (typeof PROBLEM_TYPES)[number];
  }[];
}>({
  file: 'problem-type.json',
  skill: 'ticket-triage',
  capability: 'triage',
  prepare:
    async ({ skill }) =>
    async (item) => ({
      request: triagePrompt(skill.text, [], {
        title: item.title,
        description: item.description,
        messages: [],
      }),
      judge: (text) => {
        const result = parseTriage(text, []);
        return result.problemType === item.expect
          ? []
          : [
              `problemType ${String(result.problemType)} (expected ${item.expect})`,
            ];
      },
    }),
});
