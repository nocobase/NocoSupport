import { AppCommand, CommandError } from '@nocobase/app-cli';
import { Flags } from '@oclif/core';

/** Runs the grouping's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalGrouping extends AppCommand {
  static override summary =
    'Check the same-problem grouping against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/ticket-grouping.json, several times each, and judges whether it grouped what several companies report, kept apart what only shares a topic, and named a task only when it fits. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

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
    const { flags } = await this.parse(EvalGrouping);
    const { readFile } = await import('node:fs/promises');
    const { join } = await import('node:path');
    type Expectation =
      import('../../server/providers/support-agents/eval.js').GroupingExpectation;
    interface Shown {
      number: number;
      title: string;
      description: string;
    }
    const set = JSON.parse(
      await readFile(
        join(this.rootDir, 'ai/evals/ticket-grouping.json'),
        'utf8',
      ),
    ) as {
      cases: {
        id: string;
        tickets: (Shown & { company: string })[];
        tasks: Shown[];
        expect: Expectation;
      }[];
    };

    const report = await this.withApp(async ({ app }) => {
      await app.start();
      const { agentsToken } =
        await import('@nocobase/app-plugin-agents/server/tokens');
      const { databaseManagerToken } = await import('@nocobase/db');
      const { readSetting } = await import('../../server/support/settings.js');
      const { readSkill } =
        await import('../../server/providers/support-agents/skills.js');
      const { groupingRequest, parseGrouping } =
        await import('../../server/providers/support-agents/grouping.js');
      const { judgeGrouping, reportOf } =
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
      const skill = await readSkill('ticket-grouping', {
        library: app.container.resolve(agentsToken).skills,
        connection: app.container.resolve(databaseManagerToken).connection(),
      });

      const outcomes = [];
      for (const item of set.cases) {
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
        const problems: string[] = [];
        let passed = 0;
        for (let attempt = 0; attempt < flags.runs; attempt += 1) {
          this.logToStderr(`${item.id} ${attempt + 1}/${flags.runs}`);
          let found: string[];
          try {
            const { text } = await gateway.generate({
              ...groupingRequest(skill.text, subject),
              model,
              source: 'nocosupport.eval',
              // As the run asks: the work reads many tickets at once.
              maxOutputTokens: 16_000,
            });
            found = judgeGrouping(
              parseGrouping(text, subject).map((group) => ({
                tickets: group.ticketIds.map(Number),
                task: group.taskId === null ? null : Number(group.taskId),
              })),
              item.expect,
            );
          } catch (error) {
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
