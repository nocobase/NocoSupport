import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';
import { ticketBriefSet } from '../../server/providers/support-agents/eval-sets.js';

export default class EvalBrief extends TicketEvalCommand {
  static override summary =
    'Check a ticket’s summary and next steps against their eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/ticket-brief.json, several times each, and judges where it says the ticket stands, which actions it proposed and which first. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = ticketEvalFlags;
  override async run() {
    const { flags } = await this.parse(EvalBrief);
    return this.evaluate(flags, ticketBriefSet);
  }
}
