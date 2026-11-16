import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';
import { assistantEval } from '../../server/providers/support-agents/eval-definitions.js';

export default class EvalAssistant extends TicketEvalCommand {
  static override summary =
    'Check single-turn ticket assistant answers on a real model';
  static override description =
    'Evaluates the configured support-ticket system prompt with fixed tool outputs already in context. No tools execute and no messages are sent. Tool choice and multi-turn conversations are not evaluated. Calls are charged.';
  static override flags = ticketEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalAssistant);
    return this.evaluate(flags, assistantEval);
  }
}
