import { CaseEvalCommand, caseEvalFlags } from './lib/case-eval.js';
import { groupBriefSet } from '../../server/providers/support-agents/eval-sets.js';

/** Runs the group brief's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalGroupBrief extends CaseEvalCommand {
  static override summary =
    'Check what is written of a group of tickets against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/group-brief.json, several times each, and judges whether it named what the tickets share, in the working language, without listing or counting them, without what only one of them says or a cause nobody found, left a blank where they share nothing, and kept the name of the group unless it no longer fits. Costs tokens. Use --json for the full report.';

  static override flags = caseEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalGroupBrief);
    return this.evaluateCases(flags, groupBriefSet);
  }
}
