import { AppCommand, CommandError } from '@nocobase/app-cli';
import {
  agentsToken,
  type Agents,
} from '@nocobase/app-plugin-agents/server/tokens';
import { databaseManagerToken } from '@nocobase/db';
import { Flags } from '@oclif/core';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { reportOf } from '../../../server/providers/support-agents/eval.js';
import {
  readSkill,
  type Skill,
  type ShippedSkill,
} from '../../../server/providers/support-agents/skills.js';
import { readSetting } from '../../../server/support/settings.js';
import { agentRequestSystem } from '../../../server/providers/support-agents/request-system.js';
import {
  assertEvalModelArgument,
  evalLanguagesOf,
  throwIfEvalModelUnavailable,
  type EvalLanguages,
} from './eval-context.js';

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

type GenerateRequest = Parameters<Agents['models']['gateway']['generate']>[0];
export type EvalRequest = Pick<GenerateRequest, 'system' | 'prompt'>;
type EvalFlags = { runs: number; model?: string; 'min-pass': number };

/** Shared reporting only for the new evals. Product prompts and parsing stay in their existing modules. */
export abstract class TicketEvalCommand extends AppCommand {
  protected async evaluate<
    T extends { languages: EvalLanguages; cases: { id: string }[] },
  >(
    flags: EvalFlags,
    options: {
      file: string;
      skill: ShippedSkill;
      /** Absent for the assistant, whose registered OnlineAgent scope owns its final system prompt. */
      capability?: string;
      prepare(context: { agents: Agents; skill: Skill; set: T }): Promise<
        (item: T['cases'][number]) => Promise<{
          request: EvalRequest;
          judge(text: string): string[];
        }>
      >;
    },
  ) {
    const contents = await readFile(
      join(this.rootDir, 'ai/evals', options.file),
      'utf8',
    );
    const set = JSON.parse(contents) as T;
    const languages = evalLanguagesOf(set);
    if (
      !set.cases.length ||
      new Set(set.cases.map((item) => item.id)).size !== set.cases.length
    )
      throw new CommandError(
        'Eval cases must be nonempty and have unique ids.',
        { code: 'INVALID_EVAL_SET' },
      );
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
      const agents = app.container.resolve(agentsToken);
      const skill = await readSkill(options.skill, {
        library: agents.skills,
        connection,
      });
      const prepare = await options.prepare({ agents, skill, set });
      const outcomes = [];
      for (const item of set.cases) {
        const { request, judge } = await prepare(item);
        const problems: string[] = [];
        const attempts = [];
        let passed = 0;
        for (let attempt = 0; attempt < flags.runs; attempt += 1) {
          this.logToStderr(`${item.id} ${attempt + 1}/${flags.runs}`);
          let found: string[];
          try {
            const { text } = await agents.models.gateway.generate({
              ...request,
              system: options.capability
                ? agentRequestSystem(
                    request.system,
                    options.capability,
                    languages.workingLanguage,
                    languages.customerLanguage,
                  )
                : request.system,
              model,
              source: 'nocosupport.eval',
              maxOutputTokens: 4000,
            });
            found = judge(text);
          } catch (error) {
            throwIfEvalModelUnavailable(error);
            // Provider messages may contain secrets; retain only the failure type.
            found = [error instanceof Error ? error.name : 'failed'];
          }
          attempts.push({ attempt: attempt + 1, problems: found });
          if (found.length) problems.push(...found);
          else passed += 1;
        }
        outcomes.push({
          id: item.id,
          passed,
          runs: flags.runs,
          problems: [...new Set(problems)],
          attempts,
        });
      }
      return {
        ...reportOf(outcomes, flags.runs),
        outcomes,
        model: `${model.modelService}/${model.model}`,
        languages,
        skillVersion: skill.version,
        skillHash: createHash('sha256').update(skill.text).digest('hex'),
        evalSetHash: createHash('sha256').update(contents).digest('hex'),
      };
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
