import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';
import { triageEval } from '../../server/providers/support-agents/eval-definitions.js';

export default class EvalTriage extends TicketEvalCommand {
  static override summary = 'Check triage against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/ticket-triage.json, several times each, with the skill as it stands. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = ticketEvalFlags;
  override async run() {
    const { flags } = await this.parse(EvalTriage);
    return this.evaluate(flags, triageEval);
  }
}
