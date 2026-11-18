import { CaseEvalCommand, caseEvalFlags } from './lib/case-eval.js';
import { customerReplySet } from '../../server/providers/support-agents/eval-sets.js';

/** Runs the customer agent's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalCustomerReply extends CaseEvalCommand {
  static override summary =
    'Check the customer agent against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/customer-reply.json, several times each, with its sources given, and judges whether it drafted or handed over as it should. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = caseEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalCustomerReply);
    return this.evaluateCases(flags, customerReplySet);
  }
}
