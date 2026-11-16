import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';
import { nextStepEval } from '../../server/providers/support-agents/eval-definitions.js';

export default class EvalNextStep extends TicketEvalCommand {
  static override summary =
    'Check the next steps against their eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/next-step.json, several times each, and judges which actions it proposed and which first. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = ticketEvalFlags;
  override async run() {
    const { flags } = await this.parse(EvalNextStep);
    return this.evaluate(flags, nextStepEval);
  }
}
