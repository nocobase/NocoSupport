import { AppCommand } from '@nocobase/app-cli';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { databaseManagerToken } from '@nocobase/db';

import {
  evaluateSet,
  type EvalSetEntry,
} from '../../../server/providers/support-agents/eval-sets.js';
import { assertEvalModelArgument } from './eval-context.js';
import {
  evalModelOrMissing,
  finishEval,
  type EvalFlags,
} from './ticket-eval.js';

export { baseEvalFlags as caseEvalFlags } from './ticket-eval.js';

/**
 * Commands with their own request and judgment per case share `evaluateSet` with the Evaluations page.
 */
export abstract class CaseEvalCommand extends AppCommand {
  protected async evaluateCases(flags: EvalFlags, entry: EvalSetEntry) {
    assertEvalModelArgument(flags.model);
    const report = await this.withApp(async ({ app }) => {
      await app.start();
      const agents = app.container.resolve(agentsToken);
      const connection = app.container
        .resolve(databaseManagerToken)
        .connection();
      // Read before the model is looked for: a set that cannot be read is no evaluation, and is not recorded.
      const loaded = await entry.load(this.rootDir, agents, connection);
      const { model, missing } = await evalModelOrMissing(
        connection,
        flags.model,
      );
      const { report } = await evaluateSet(entry, {
        rootDir: this.rootDir,
        agents,
        connection,
        model: model ?? null,
        missing,
        runs: flags.runs,
        minPass: flags['min-pass'],
        environment: flags.environment,
        loaded,
        progress: (id, attempt) =>
          this.logToStderr(`${id} ${attempt}/${flags.runs}`),
      });
      return report;
    });
    return finishEval(this, report, flags['min-pass'], {
      percent: Math.round(report.passAll * 100),
    });
  }
}
