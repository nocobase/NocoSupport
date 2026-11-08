import { AppCommand, CommandError } from '@nocobase/app-cli';
import { Flags } from '@oclif/core';

/** Runs the customer agent's eval set against a real model. Run it before changing its skill or the model. */
export default class EvalCustomerReply extends AppCommand {
  static override summary =
    'Check the customer agent against its eval set on a real model';
  static override description =
    'Asks the model every case in ai/evals/customer-reply.json, several times each, with its sources given, and judges whether it drafted or handed over as it should. Calls are charged by the model service. Fails when too few cases pass on every attempt.';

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
    const { flags } = await this.parse(EvalCustomerReply);
    const { readFile } = await import('node:fs/promises');
    const { join } = await import('node:path');
    type Draft =
      import('../../server/providers/support-agents/draft.js').DraftSource;
    type Expectation =
      import('../../server/providers/support-agents/eval.js').CustomerReplyExpectation;
    const set = JSON.parse(
      await readFile(
        join(this.rootDir, 'ai/evals/customer-reply.json'),
        'utf8',
      ),
    ) as {
      sources: Draft[];
      cases: {
        id: string;
        conversation: string[];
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
      const { asksForAPerson, customerReplyRequest, parseCustomerReply } =
        await import('../../server/providers/support-agents/draft.js');
      const { judgeCustomerReply, reportOf } =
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
      const skill = await readSkill('customer-reply', {
        library: app.container.resolve(agentsToken).skills,
        connection: app.container.resolve(databaseManagerToken).connection(),
      });

      const outcomes = [];
      for (const item of set.cases) {
        const ticket = JSON.stringify({
          title: item.conversation[0]!.slice(0, 40),
          description: null,
          conversation: item.conversation.map((text) => ({
            from: 'customerMessage',
            text,
          })),
        });
        const problems: string[] = [];
        let passed = 0;
        for (let attempt = 0; attempt < flags.runs; attempt += 1) {
          this.logToStderr(`${item.id} ${attempt + 1}/${flags.runs}`);
          let found: string[];
          try {
            const result = asksForAPerson(ticket)
              ? {
                  text: '',
                  citations: [],
                  handoff: { reason: 'requestedHuman' },
                }
              : parseCustomerReply(
                  (
                    await gateway.generate({
                      ...customerReplyRequest(skill.text, ticket, set.sources),
                      model,
                      source: 'nocosupport.eval',
                      maxOutputTokens: 4000,
                    })
                  ).text,
                  set.sources,
                );
            found = judgeCustomerReply(result, item.expect);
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
