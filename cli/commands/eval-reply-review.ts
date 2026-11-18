import { CaseEvalCommand, caseEvalFlags } from './lib/case-eval.js';
import { replyReviewSet } from '../../server/providers/support-agents/eval-sets.js';

/** Runs the reply review's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalReplyReview extends CaseEvalCommand {
  static override summary =
    'Check the reply review against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/reply-review.json, several times each, and judges whether its score and the issues it found fit the reply. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = caseEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalReplyReview);
    return this.evaluateCases(flags, replyReviewSet);
  }
}
