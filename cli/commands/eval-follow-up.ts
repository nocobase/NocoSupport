import { AppCommand, CommandError } from '@nocobase/app-cli';
import { Flags } from '@oclif/core';
import { agentRequestSystem } from '../../server/providers/support-agents/request-system.js';
import {
  assertEvalModelArgument,
  evalLanguagesOf,
  throwIfEvalModelUnavailable,
  type EvalLanguages,
} from './lib/eval-context.js';

/** Runs the follow-up's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalFollowUp extends AppCommand {
  static override summary =
    'Check the follow-up drafts against their eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/follow-up.json, several times each, and judges whether it had something to tell the customer, said what it should, and kept the task’s internal notes to itself. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

  static override flags = {
    runs: Flags.integer({
      description: 'Attempts per case; a case passes only if all of them do.',
      default: 3,
      min: 1,
      max: 10,
    }),
    model: Flags.string({
      description:
        'The model as service/model. Defaults to the one in the Agent settings.',
    }),
    'min-pass': Flags.integer({
      description: 'The percentage of cases that must pass, or the run fails.',
      default: 80,
      min: 0,
      max: 100,
    }),
  };

  override async run() {
    const { flags } = await this.parse(EvalFollowUp);
    assertEvalModelArgument(flags.model);
    const { readFile } = await import('node:fs/promises');
    const { join } = await import('node:path');
    type Expectation =
      import('../../server/providers/support-agents/eval.js').FollowUpExpectation;
    const set = JSON.parse(
      await readFile(join(this.rootDir, 'ai/evals/follow-up.json'), 'utf8'),
    ) as {
      languages: EvalLanguages;
      cases: {
        id: string;
        customerLanguage: string;
        conversation: string[];
        /** A task with its notes, or an approval with its decision. */
        task: Record<string, unknown>;
        expect: Expectation;
      }[];
    };
    const languages = evalLanguagesOf(set);
    for (const item of set.cases)
      evalLanguagesOf({
        languages: { ...languages, customerLanguage: item.customerLanguage },
      });

    const report = await this.withApp(async ({ app }) => {
      await app.start();
      const { agentsToken } =
        await import('@nocobase/app-plugin-agents/server/tokens');
      const { databaseManagerToken } = await import('@nocobase/db');
      const { readSetting } = await import('../../server/support/settings.js');
      const { readSkill } =
        await import('../../server/providers/support-agents/skills.js');
      const { followUpRequest, parseFollowUp } =
        await import('../../server/providers/support-agents/follow-up.js');
      const { judgeFollowUp, reportOf } =
        await import('../../server/providers/support-agents/eval.js');

      const setting = await readSetting(
        app.container.resolve(databaseManagerToken).connection(),
        'agent',
      );
      const at = flags.model?.indexOf('/') ?? -1;
      const model =
        flags.model && at > 0
          ? {
              modelService: flags.model.slice(0, at),
              model: flags.model.slice(at + 1),
            }
          : setting.values.model;
      if (!model)
        throw new CommandError('No model is chosen.', {
          code: 'NO_MODEL',
          suggestions: [
            'Choose one under Settings → Agent, or pass --model service/model.',
          ],
        });
      const gateway = app.container.resolve(agentsToken).models.gateway;
      // What runs follow now: the library's current version, as people edited it.
      const skill = await readSkill('follow-up', {
        library: app.container.resolve(agentsToken).skills,
        connection: app.container.resolve(databaseManagerToken).connection(),
      });

      const outcomes = [];
      for (const item of set.cases) {
        // The same shape the run gives the model: the ticket's conversation, and the task with its notes.
        const subject = {
          ticket: JSON.stringify({
            title: item.conversation[0]!.slice(0, 40),
            description: null,
            conversation: item.conversation.map((text) => ({
              from: 'customerMessage',
              text,
            })),
          }),
          task: JSON.stringify(item.task),
        };
        const problems: string[] = [];
        let passed = 0;
        for (let attempt = 0; attempt < flags.runs; attempt += 1) {
          this.logToStderr(`${item.id} ${attempt + 1}/${flags.runs}`);
          let found: string[];
          try {
            const request = followUpRequest(skill.text, subject);
            const { text } = await gateway.generate({
              ...request,
              system: agentRequestSystem(
                request.system,
                'followUp',
                languages.workingLanguage,
                item.customerLanguage,
              ),
              model,
              source: 'nocosupport.eval',
              maxOutputTokens: 4000,
            });
            found = judgeFollowUp(
              parseFollowUp(text, { taskId: item.id }),
              item.expect,
            );
          } catch (error) {
            throwIfEvalModelUnavailable(error);
            found = [error instanceof Error ? error.name : 'failed'];
          }
          if (found.length) problems.push(...found);
          else passed += 1;
        }
        outcomes.push({
          id: item.id,
          passed,
          runs: flags.runs,
          problems: [...new Set(problems)],
        });
      }
      return {
        ...reportOf(outcomes, flags.runs),
        model: `${model.modelService}/${model.model}`,
        languages,
        skillVersion: skill.version,
      };
    });

    for (const outcome of report.outcomes)
      this.log(
        `${outcome.passed === outcome.runs ? 'pass' : 'FAIL'}  ${outcome.id}  ${outcome.passed}/${outcome.runs}${
          outcome.problems.length ? `  ${outcome.problems.join('; ')}` : ''
        }`,
      );
    const percent = Math.round(report.passAll * 100);
    this.log(
      `${percent}% of ${report.cases} cases pass on all ${report.runs} attempts (${Math.round(report.passOnce * 100)}% of attempts), ${report.model}, skill ${report.skillVersion}`,
    );
    if (percent < flags['min-pass'])
      throw new CommandError(
        `Only ${percent}% of cases pass; ${flags['min-pass']}% are required.`,
        { code: 'EVAL_BELOW_GATE', details: { percent } },
      );
    return report;
  }
}
