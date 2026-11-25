import { CaseEvalCommand, caseEvalFlags } from './lib/case-eval.js';
import { messageTranslationSet } from '../../server/providers/support-agents/eval-sets.js';

/** Runs the message translation's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalMessageTranslation extends CaseEvalCommand {
  static override summary =
    'Check the message translation against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/message-translation.json, several times each, and judges the language it found the customer writing in, whether they asked for one, and whether its translation carries the facts and keeps code, logs, names and Markdown as written. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = caseEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalMessageTranslation);
    return this.evaluateCases(flags, messageTranslationSet);
  }
}
