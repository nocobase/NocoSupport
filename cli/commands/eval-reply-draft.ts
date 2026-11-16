import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';
import { replyDraftEval } from '../../server/providers/support-agents/eval-definitions.js';

export default class EvalReplyDraft extends TicketEvalCommand {
  static override summary =
    'Check staff reply drafts against fixed knowledge sources on a real model';
  static override description =
    'Evaluates reply-draft with the product prompt and parser. Sources are fixed: search and tool selection are not evaluated. Calls are charged. Every attempt must pass.';
  static override flags = ticketEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalReplyDraft);
    return this.evaluate(flags, replyDraftEval);
  }
}
