import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';
import { followUpEval } from '../../server/providers/support-agents/eval-definitions.js';

export default class EvalFollowUp extends TicketEvalCommand {
  static override summary =
    'Check the follow-up drafts against their eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/follow-up.json, several times each, and judges whether it had something to tell the customer, said what it should, and kept the task’s internal notes to itself. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = ticketEvalFlags;
  override async run() {
    const { flags } = await this.parse(EvalFollowUp);
    return this.evaluate(flags, followUpEval);
  }
}
