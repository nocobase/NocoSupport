import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';
import { summaryEval } from '../../server/providers/support-agents/eval-definitions.js';

export default class EvalSummary extends TicketEvalCommand {
  static override summary =
    'Check ticket summaries against a fixed eval set on a real model';
  static override description =
    'Evaluates the current ticket-summary skill, using isolated fixture tickets and the product prompt builder. Calls are charged. A case passes only when every attempt passes.';
  static override flags = ticketEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalSummary);
    return this.evaluate(flags, summaryEval);
  }
}
