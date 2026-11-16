import { CaseEvalCommand, caseEvalFlags } from './lib/case-eval.js';
import type { GroupingExpectation } from '../../server/providers/support-agents/eval.js';
import { judgeGrouping } from '../../server/providers/support-agents/eval.js';
import {
  insightRequest,
  parseThemes,
} from '../../server/providers/support-agents/insight.js';

/** Runs the weekly insight's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalInsight extends CaseEvalCommand {
  static override summary =
    'Check the weekly themes against their eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/weekly-insight.json, several times each, and judges whether the themes it names hold the tickets they should and keep apart what has nothing in common. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = caseEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalInsight);
    return this.evaluateCases<{
      cases: {
        id: string;
        tickets: { number: number; title: string; description: string }[];
        expect: {
          themes: GroupingExpectation['groups'];
          apart?: GroupingExpectation['apart'];
        };
      }[];
    }>(flags, {
      file: 'weekly-insight.json',
      skill: 'weekly-insight',
      async attempt(item, { gateway, model, skill }) {
        // The same shape the run gives the model: the week's tickets by number.
        const prompt = JSON.stringify({ tickets: item.tickets });
        const shown = item.tickets.map((row) => ({
          id: String(row.number),
          number: row.number,
        }));
        const { text } = await gateway.generate({
          ...insightRequest(skill.text, prompt),
          model,
          source: 'nocosupport.eval',
          // As the run asks: the work reads many tickets at once.
          maxOutputTokens: 16_000,
        });
        return judgeGrouping(
          parseThemes(text, shown).map((theme) => ({
            tickets: theme.ticketIds.map(Number),
            task: null,
          })),
          { groups: item.expect.themes, apart: item.expect.apart },
        );
      },
    });
  }
}
