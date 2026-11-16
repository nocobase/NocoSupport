import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';
import { investigationEval } from '../../server/providers/support-agents/eval-investigation.js';

export default class EvalInvestigation extends TicketEvalCommand {
  static override summary =
    'Check new-ticket investigations against fixed material on a real model';
  static override description =
    'Evaluates ticket-investigation with the product prompt and parser. The company tickets, articles, tasks and checked sources are fixed: retrieval and permissions are not evaluated. Calls are charged. Every attempt must pass.';
  static override flags = ticketEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalInvestigation);
    return this.evaluate(flags, investigationEval);
  }
}
