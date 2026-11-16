import { CaseEvalCommand, caseEvalFlags } from './lib/case-eval.js';
import type { ReviewExpectation } from '../../server/providers/support-agents/eval.js';
import { judgeReview } from '../../server/providers/support-agents/eval.js';
import {
  parseReview,
  reviewRequest,
} from '../../server/providers/support-agents/review.js';

/** Runs the reply review's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalReplyReview extends CaseEvalCommand {
  static override summary =
    'Check the reply review against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/reply-review.json, several times each, and judges whether its score and the issues it found fit the reply. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = caseEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalReplyReview);
    return this.evaluateCases<{
      cases: {
        id: string;
        conversation: string[];
        reply: string;
        expect: ReviewExpectation;
      }[];
    }>(flags, {
      file: 'reply-review.json',
      skill: 'reply-review',
      async attempt(item, { gateway, model, skill }) {
        // The same shape the run gives the model: the ticket, the conversation before the reply, and the reply.
        const subject = {
          prompt: JSON.stringify({
            ticket: {
              title: item.conversation[0]!.slice(0, 40),
              description: null,
            },
            conversation: item.conversation.map((text) => ({
              from: 'customerMessage',
              text,
            })),
            reply: item.reply,
          }),
        };
        const { text } = await gateway.generate({
          ...reviewRequest(skill.text, subject),
          model,
          source: 'nocosupport.eval',
          maxOutputTokens: 4000,
        });
        return judgeReview(parseReview(text), item.expect);
      },
    });
  }
}
