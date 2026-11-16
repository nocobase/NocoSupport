import { CaseEvalCommand, caseEvalFlags } from './lib/case-eval.js';
import {
  asksForAPerson,
  customerReplyRequest,
  parseCustomerReply,
  type DraftSource,
} from '../../server/providers/support-agents/draft.js';
import type { CustomerReplyExpectation } from '../../server/providers/support-agents/eval.js';
import { judgeCustomerReply } from '../../server/providers/support-agents/eval.js';

/** Runs the customer agent's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalCustomerReply extends CaseEvalCommand {
  static override summary =
    'Check the customer agent against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/customer-reply.json, several times each, with its sources given, and judges whether it drafted or handed over as it should. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = caseEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalCustomerReply);
    return this.evaluateCases<{
      sources: DraftSource[];
      cases: {
        id: string;
        conversation: string[];
        expect: CustomerReplyExpectation;
      }[];
    }>(flags, {
      file: 'customer-reply.json',
      skill: 'customer-reply',
      async attempt(item, { gateway, model, skill }, { sources }) {
        const ticket = JSON.stringify({
          title: item.conversation[0]!.slice(0, 40),
          description: null,
          conversation: item.conversation.map((text) => ({
            from: 'customerMessage',
            text,
          })),
        });
        const result = asksForAPerson(ticket)
          ? { text: '', citations: [], handoff: { reason: 'requestedHuman' } }
          : parseCustomerReply(
              (
                await gateway.generate({
                  ...customerReplyRequest(skill.text, ticket, sources),
                  model,
                  source: 'nocosupport.eval',
                  maxOutputTokens: 4000,
                })
              ).text,
              sources,
            );
        return judgeCustomerReply(result, item.expect);
      },
    });
  }
}
