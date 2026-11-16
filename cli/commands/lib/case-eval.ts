import { AppCommand } from '@nocobase/app-cli';
import {
  agentsToken,
  type Agents,
} from '@nocobase/app-plugin-agents/server/tokens';
import { databaseManagerToken } from '@nocobase/db';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { reportOf } from '../../../server/providers/support-agents/eval.js';
import {
  addAttempt,
  evalSetOf,
  recordEvaluation,
  sourceCommitOf,
  startCase,
} from '../../../server/providers/support-agents/eval-record.js';
import { evalHash } from '../../../server/providers/support-agents/eval-runner.js';
import {
  readSkill,
  type ShippedSkill,
  type Skill,
} from '../../../server/providers/support-agents/skills.js';
import {
  evalModelOrMissing,
  finishEval,
  type EvalFlags,
} from './ticket-eval.js';

export { ticketEvalFlags as caseEvalFlags } from './ticket-eval.js';

type Gateway = Agents['models']['gateway'];
export interface CaseAttempt {
  readonly gateway: Gateway;
  readonly model: Parameters<Gateway['generate']>[0]['model'];
  readonly skill: Skill;
}

/**
 * The eval commands that keep their own request and judgment per case (customer reply, grouping, weekly insight and
 * reply review): they read no frozen languages and score any failed call, whatever its cause, as a failed attempt.
 * What they share with the others is the loop, the report and its record on the Evaluations page.
 */
export abstract class CaseEvalCommand extends AppCommand {
  protected async evaluateCases<
    S extends { readonly cases: readonly { readonly id: string }[] },
  >(
    flags: EvalFlags,
    options: {
      readonly file: string;
      readonly skill: ShippedSkill;
      /** One attempt at a case: the problems found, none when it passed. */
      attempt(
        item: S['cases'][number],
        context: CaseAttempt,
        set: S,
      ): Promise<string[]>;
    },
  ) {
    const contents = await readFile(
      join(this.rootDir, 'ai/evals', options.file),
      'utf8',
    );
    const set = JSON.parse(contents) as S;
    const report = await this.withApp(async ({ app }) => {
      await app.start();
      const agents = app.container.resolve(agentsToken);
      const connection = app.container
        .resolve(databaseManagerToken)
        .connection();
      const { model, missing } = await evalModelOrMissing(
        connection,
        flags.model,
      );
      // What runs follow now: the library's current version, as people edited it.
      const skill = await readSkill(options.skill, {
        library: agents.skills,
        connection,
      });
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
          const metadata = {
            skillVersion: skill.version,
            skillHash: evalHash(skill.text),
            evalSetHash: evalHash(contents),
          };
          record.metadata = metadata;
          record.caseIds = set.cases.map((item) => item.id);
          // Without a model nothing runs; the record names every case as not run.
          if (!model) throw missing;
          for (const item of set.cases) {
            const outcome = startCase(record, item.id, flags.runs);
            for (let attempt = 0; attempt < flags.runs; attempt += 1) {
              this.logToStderr(`${item.id} ${attempt + 1}/${flags.runs}`);
              let found: string[];
              try {
                found = await options.attempt(
                  item,
                  { gateway: agents.models.gateway, model, skill },
                  set,
                );
              } catch (error) {
                found = [error instanceof Error ? error.name : 'failed'];
              }
              addAttempt(outcome, found);
            }
          }
          return {
            ...reportOf(record.outcomes, flags.runs),
            outcomes: record.outcomes,
            model: `${model.modelService}/${model.model}`,
            file: options.file,
            ...metadata,
          };
        },
      );
      return report;
    });
    return finishEval(this, report, flags['min-pass'], {
      percent: Math.round(report.passAll * 100),
    });
  }
}
