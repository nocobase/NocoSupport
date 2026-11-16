import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';
import { problemTypeEval } from '../../server/providers/support-agents/eval-problem-type.js';

export default class EvalProblemType extends TicketEvalCommand {
  static override summary =
    'Check ticket problem type classification on a real model';
  static override flags = ticketEvalFlags;
  override async run() {
    const { flags } = await this.parse(EvalProblemType);
    return this.evaluate(flags, problemTypeEval);
  }
}
