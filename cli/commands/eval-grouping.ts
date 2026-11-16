import { CaseEvalCommand, caseEvalFlags } from './lib/case-eval.js';
import type { GroupingExpectation } from '../../server/providers/support-agents/eval.js';
import { judgeGrouping } from '../../server/providers/support-agents/eval.js';
import {
  groupingRequest,
  parseGrouping,
} from '../../server/providers/support-agents/grouping.js';

interface Shown {
  number: number;
  title: string;
  description: string;
}

/** Runs the grouping's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalGrouping extends CaseEvalCommand {
  static override summary =
    'Check the same-problem grouping against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/ticket-grouping.json, several times each, and judges whether it grouped what several companies report, kept apart what only shares a topic, and named a task only when it fits. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = caseEvalFlags;

  override async run() {
    const { flags } = await this.parse(EvalGrouping);
    return this.evaluateCases<{
      cases: {
        id: string;
        tickets: (Shown & { company: string })[];
        tasks: Shown[];
        expect: GroupingExpectation;
      }[];
    }>(flags, {
      file: 'ticket-grouping.json',
      skill: 'ticket-grouping',
      async attempt(item, { gateway, model, skill }) {
        // The same shape the run gives the model: companies by letter, and the open tasks.
        const subject = {
          prompt: JSON.stringify({ tickets: item.tickets, tasks: item.tasks }),
          tickets: item.tickets.map((row) => ({
            id: String(row.number),
            number: row.number,
            companyId: row.company,
          })),
          tasks: item.tasks.map((row) => ({
            id: String(row.number),
            number: row.number,
          })),
        };
        const { text } = await gateway.generate({
          ...groupingRequest(skill.text, subject),
          model,
          source: 'nocosupport.eval',
          // As the run asks: the work reads many tickets at once.
          maxOutputTokens: 16_000,
        });
        return judgeGrouping(
          parseGrouping(text, subject).map((group) => ({
            tickets: group.ticketIds.map(Number),
            task: group.taskId === null ? null : Number(group.taskId),
          })),
          item.expect,
        );
      },
    });
  }
}
