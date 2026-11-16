import { createAuthorization } from '@nocobase/authorization/core';

import { ASSISTANT_SCOPE } from '../../server/providers/support-agents/assistant.js';
import {
  judgeText,
  type TextExpectation,
} from '../../server/providers/support-agents/eval.js';
import { TicketEvalCommand, ticketEvalFlags } from './lib/ticket-eval.js';
import type { EvalLanguages } from './lib/eval-context.js';

export default class EvalAssistant extends TicketEvalCommand {
  static override summary =
    'Check single-turn ticket assistant answers on a real model';
  static override description =
    'Evaluates the configured support-ticket system prompt with fixed tool outputs already in context. No tools execute and no messages are sent. Tool choice and multi-turn conversations are not evaluated. Calls are charged.';
  static override flags = ticketEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalAssistant);
    return this.evaluate<{
      languages: EvalLanguages;
      cases: {
        id: string;
        instruction: string;
        toolResults: Record<string, unknown>;
        expect: TextExpectation;
      }[];
    }>(flags, {
      file: 'ticket-assistant.json',
      skill: 'ticket-assistant',
      prepare: async ({ agents }) => {
        // Resolve the registered product prompt, including its invariant rules. The synthetic identity has no grants;
        // only scope configuration is read, and none of its tools are bound or executed.
        const configuration = await agents.onlineAgent.configurator.resolve(
          {
            user: { id: 'eval' },
            authorization: createAuthorization({ plugins: [] }).for({
              principal: { type: 'user', id: 'eval' },
            }),
            credentials: null,
          },
          { scope: [ASSISTANT_SCOPE] },
        );
        return async (item) => ({
          request: {
            system: configuration.systemPrompt,
            prompt: JSON.stringify({
              instruction: item.instruction,
              toolResults: item.toolResults,
            }),
          },
          judge: (text) => judgeText(text, item.expect),
        });
      },
    });
  }
}
