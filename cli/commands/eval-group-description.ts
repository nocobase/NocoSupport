import { CaseEvalCommand, caseEvalFlags } from './lib/case-eval.js';
import { groupDescriptionSet } from '../../server/providers/support-agents/eval-sets.js';

/** Runs the group description's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalGroupDescription extends CaseEvalCommand {
  static override summary =
    'Check what is written of a group of tickets against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/group-description.json, several times each, and judges whether it named what the tickets share, in the working language, without listing or counting them, without what only one of them says or a cause nobody found, and left a blank where they share nothing. Costs tokens. Use --json for the full report.';

  static override flags = caseEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalGroupDescription);
    return this.evaluateCases(flags, groupDescriptionSet);
  }
}
