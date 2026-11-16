import { AppCommand, CommandError } from '@nocobase/app-cli';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { databaseManagerToken } from '@nocobase/db';
import { Flags } from '@oclif/core';

import { readSetting } from '../../../server/support/settings.js';
import { assertEvalModelArgument, type EvalLanguages } from './eval-context.js';
import {
  runEvaluation,
  type EvalDefinition,
} from '../../../server/providers/support-agents/eval-runner.js';
export type { EvalRequest } from '../../../server/providers/support-agents/eval-runner.js';
export const ticketEvalFlags = {
  runs: Flags.integer({
    description: 'Attempts per case; all must pass.',
    default: 3,
    min: 1,
    max: 10,
  }),
  model: Flags.string({
    description: 'The model as service/model; defaults to Agent settings.',
  }),
  'min-pass': Flags.integer({
    description: 'Required percentage of cases passing every attempt.',
    default: 80,
    min: 0,
    max: 100,
  }),
};

type EvalFlags = { runs: number; model?: string; 'min-pass': number };

export abstract class TicketEvalCommand extends AppCommand {
  protected async evaluate<
    T extends { languages: EvalLanguages; cases: readonly { id: string }[] },
  >(flags: EvalFlags, options: EvalDefinition<T>) {
    assertEvalModelArgument(flags.model);
    const report = await this.withApp(async ({ app }) => {
      await app.start();
      const connection = app.container
        .resolve(databaseManagerToken)
        .connection();
      const setting = await readSetting(connection, 'agent');
      const at = flags.model?.indexOf('/') ?? -1;
      const model = flags.model
        ? {
            modelService: flags.model.slice(0, at),
            model: flags.model.slice(at + 1),
          }
        : setting.values.model;
      if (!model)
        throw new CommandError('No model is chosen.', {
          code: 'NO_MODEL',
          suggestions: [
            'Choose an authorized model in Agent settings, or pass --model service/model.',
          ],
        });
      return runEvaluation(
        {
          rootDir: this.rootDir,
          agents: app.container.resolve(agentsToken),
          connection,
          model,
          runs: flags.runs,
          progress: (id, attempt) =>
            this.logToStderr(`${id} ${attempt}/${flags.runs}`),
        },
        options,
      );
    });
    for (const outcome of report.outcomes)
      this.log(
        `${outcome.passed === outcome.runs ? 'pass' : 'FAIL'}  ${outcome.id}  ${outcome.passed}/${outcome.runs}${outcome.problems.length ? `  ${outcome.problems.join('; ')}` : ''}`,
      );
    const percent = Math.round(report.passAll * 100);
    this.log(
      `${percent}% of ${report.cases} cases pass on all ${report.runs} attempts (${Math.round(report.passOnce * 100)}% of attempts), ${report.model}, skill ${report.skillVersion}`,
    );
    if (percent < flags['min-pass'])
      throw new CommandError(
        `Only ${percent}% of cases pass; ${flags['min-pass']}% are required.`,
        {
          code: 'EVAL_BELOW_GATE',
          details: { report },
        },
      );
    return report;
  }
}
