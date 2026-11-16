import {
  draftRequest,
  type DraftSource,
} from '../../server/providers/support-agents/draft.js';
import {
  judgeReplyDraft,
  type ReplyDraftExpectation,
} from '../../server/providers/support-agents/eval.js';
import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';
import type { EvalLanguages } from './lib/eval-context.js';

export default class EvalReplyDraft extends TicketEvalCommand {
  static override summary =
    'Check staff reply drafts against fixed knowledge sources on a real model';
  static override description =
    'Evaluates reply-draft with the product prompt and parser. Sources are fixed: search and tool selection are not evaluated. Calls are charged. Every attempt must pass.';
  static override flags = ticketEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalReplyDraft);
    return this.evaluate<{
      languages: EvalLanguages;
      cases: {
        id: string;
        ticket: Record<string, unknown>;
        sources: DraftSource[];
        expect: ReplyDraftExpectation;
      }[];
    }>(flags, {
      file: 'reply-draft.json',
      skill: 'reply-draft',
      capability: 'draft',
      prepare:
        async ({ skill }) =>
        async (item) => ({
          request: draftRequest(
            skill.text,
            JSON.stringify(item.ticket),
            item.sources,
          ),
          judge: (text) => judgeReplyDraft(text, item.sources, item.expect),
        }),
    });
  }
}
