import { CaseEvalCommand, caseEvalFlags } from './lib/case-eval.js';
import { groupingSet } from '../../server/providers/support-agents/eval-sets.js';

/** Runs the grouping's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalGrouping extends CaseEvalCommand {
  static override summary =
    'Check the same-problem grouping against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/ticket-grouping.json, several times each, and judges whether it grouped what several companies report, kept apart what only shares a topic, and named a task only when it fits. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = caseEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalGrouping);
    return this.evaluateCases(flags, groupingSet);
  }
}
