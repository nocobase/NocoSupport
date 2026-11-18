import { CaseEvalCommand, caseEvalFlags } from './lib/case-eval.js';
import { insightSet } from '../../server/providers/support-agents/eval-sets.js';

/** Runs the weekly insight's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalInsight extends CaseEvalCommand {
  static override summary =
    'Check the weekly themes against their eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/weekly-insight.json, several times each, and judges whether the themes it names hold the tickets they should and keep apart what has nothing in common. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = caseEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalInsight);
    return this.evaluateCases(flags, insightSet);
  }
}
