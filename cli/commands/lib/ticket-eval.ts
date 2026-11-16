import { AppCommand, CommandError, appPath } from '@nocobase/app-cli';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { databaseManagerToken } from '@nocobase/db';
import { Flags } from '@oclif/core';

import { readSetting } from '../../../server/support/settings.js';
import { assertEvalModelArgument, type EvalLanguages } from './eval-context.js';
import {
  loadEvaluation,
  runEvaluation,
  parseEvalCaseIds,
  selectEvalCases,
  type EvalDefinition,
} from '../../../server/providers/support-agents/eval-runner.js';
import {
  DEFAULT_MIN_PASS,
  evalSetOf,
  recordEvaluation,
  sourceCommitOf,
} from '../../../server/providers/support-agents/eval-record.js';
import { openEvalDiagnostics } from '../../../server/providers/support-agents/eval-diagnostics.js';
export type { EvalRequest } from '../../../server/providers/support-agents/eval-runner.js';
export const baseEvalFlags = {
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
    default: DEFAULT_MIN_PASS,
    min: 0,
    max: 100,
  }),
  environment: Flags.string({
    description:
      'Where this runs, kept with the result on the Evaluations page, such as local or a test installation’s name.',
    default: 'local',
  }),
};
export const ticketEvalFlags = {
  ...baseEvalFlags,
  cases: Flags.string({
    description:
      'Comma-separated case-id whitelist; unknown or duplicate ids call no model.',
  }),
  'synthetic-diagnostics': appPath({
    description:
      'Explicitly export synthetic-fixture inputs and full responses to a NEW JSONL file. Never use with personal data.',
  }),
};

export type EvalFlags = {
  runs: number;
  model?: string;
  'min-pass': number;
  environment: string;
  cases?: string;
  'synthetic-diagnostics'?: string;
};

/** The model chosen with `--model service/model`, else the one in the Agent settings. */
export async function evalModelOf(
  connection: Parameters<typeof readSetting>[0],
  flag: string | undefined,
) {
  const at = flag?.indexOf('/') ?? -1;
  const model =
    flag && at > 0
      ? { modelService: flag.slice(0, at), model: flag.slice(at + 1) }
      : (await readSetting(connection, 'agent')).values.model;
  if (!model)
    throw new CommandError('No model is chosen.', {
      code: 'NO_MODEL',
      suggestions: [
        'Choose an authorized model in Agent settings, or pass --model service/model.',
      ],
    });
  return model;
}

/**
 * The model as `evalModelOf` finds it, or the `NO_MODEL` error when none is chosen: an evaluation without a model is
 * still recorded, as unverified, before that error is thrown again.
 */
export async function evalModelOrMissing(
  connection: Parameters<typeof readSetting>[0],
  flag: string | undefined,
) {
  try {
    return { model: await evalModelOf(connection, flag) };
  } catch (error) {
    if ((error as { code?: unknown }).code !== 'NO_MODEL') throw error;
    return { missing: error };
  }
}

/** Prints a report as every eval command does, and fails below the gate with the whole report in its details. */
export function finishEval<
  R extends {
    outcomes: readonly {
      id: string;
      passed: number;
      runs: number;
      problems: readonly string[];
    }[];
    passAll: number;
    passOnce: number;
    cases: number;
    runs: number;
    model: string;
    skillVersion: string;
  },
>(
  command: AppCommand,
  report: R,
  minPass: number,
  details: Record<string, unknown> = {},
): R {
  for (const outcome of report.outcomes)
    command.log(
      `${outcome.passed === outcome.runs ? 'pass' : 'FAIL'}  ${outcome.id}  ${outcome.passed}/${outcome.runs}${outcome.problems.length ? `  ${outcome.problems.join('; ')}` : ''}`,
    );
  const percent = Math.round(report.passAll * 100);
  command.log(
    `${percent}% of ${report.cases} cases pass on all ${report.runs} attempts (${Math.round(report.passOnce * 100)}% of attempts), ${report.model}, skill ${report.skillVersion}`,
  );
  if (percent < minPass)
    throw new CommandError(
      `Only ${percent}% of cases pass; ${minPass}% are required.`,
      { code: 'EVAL_BELOW_GATE', details: { ...details, report } },
    );
  return report;
}

export abstract class TicketEvalCommand extends AppCommand {
  protected async evaluate<
    T extends { languages: EvalLanguages; cases: readonly { id: string }[] },
  >(flags: EvalFlags, options: EvalDefinition<T>) {
    assertEvalModelArgument(flags.model);
    const caseIds = parseEvalCaseIds(flags.cases);
    const report = await this.withApp(async ({ app }) => {
      await app.start();
      const connection = app.container
        .resolve(databaseManagerToken)
        .connection();
      const agents = app.container.resolve(agentsToken);
      const loaded = await loadEvaluation(
        this.rootDir,
        options,
        agents,
        connection,
      );
      const selected = selectEvalCases(loaded.set.cases, caseIds);
      const diagnostic = flags['synthetic-diagnostics']
        ? await openEvalDiagnostics(flags['synthetic-diagnostics'])
        : undefined;
      try {
        const { model, missing } = await evalModelOrMissing(
          connection,
          flags.model,
        );
        const { report } = await recordEvaluation(
          connection,
          {
            evalSet: evalSetOf(options.file),
            environment: flags.environment,
            sourceCommit: await sourceCommitOf(this.rootDir),
            model: model ? `${model.modelService}/${model.model}` : null,
            runs: flags.runs,
            minPass: flags['min-pass'],
          },
          async (record) => {
            if (!model) {
              // Nothing runs, but the record still names every case and what it would have evaluated.
              record.metadata = loaded.metadata;
              record.caseIds = selected.map((item) => item.id);
              throw missing;
            }
            return runEvaluation(
              {
                rootDir: this.rootDir,
                agents,
                connection,
                model,
                runs: flags.runs,
                record,
                caseIds,
                diagnostic: diagnostic?.write,
                progress: (id, attempt) =>
                  this.logToStderr(`${id} ${attempt}/${flags.runs}`),
              },
              options,
            );
          },
        );
        return report;
      } finally {
        await diagnostic?.close();
      }
    });
    return finishEval(this, report, flags['min-pass']);
  }
}
