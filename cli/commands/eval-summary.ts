import {
  judgeText,
  type TextExpectation,
} from '../../server/providers/support-agents/eval.js';
import { parseSummary } from '../../server/providers/support-agents/summary.js';
import {
  summaryFixtureRequest,
  type SummaryFixture,
} from './lib/summary-fixture.js';
import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';

export default class EvalSummary extends TicketEvalCommand {
  static override summary =
    'Check ticket summaries against a fixed eval set on a real model';
  static override description =
    'Evaluates the current ticket-summary skill, using isolated fixture tickets and the product prompt builder. Calls are charged. A case passes only when every attempt passes.';
  static override flags = ticketEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalSummary);
    return this.evaluate<{
      cases: (SummaryFixture & { id: string; expect: TextExpectation })[];
    }>(flags, {
      file: 'ticket-summary.json',
      skill: 'ticket-summary',
      prepare:
        async ({ skill }) =>
        async (item) => ({
          request: await summaryFixtureRequest(skill.text, item),
          judge: (text) => judgeText(parseSummary(text).text, item.expect),
        }),
    });
  }
}
