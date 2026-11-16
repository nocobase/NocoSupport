import { CommandError } from '@nocobase/app-cli';
import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { reportOf } from './eval.js';
import { readSkill, type Skill, type ShippedSkill } from './skills.js';
import { agentRequestSystem } from './request-system.js';
import { addAttempt, startCase, type EvalProgress } from './eval-record.js';
import {
  evalLanguagesOf,
  throwIfEvalModelUnavailable,
  type EvalLanguages,
} from './eval-context.js';

type GenerateRequest = Parameters<Agents['models']['gateway']['generate']>[0];
export type EvalRequest = Pick<GenerateRequest, 'system' | 'prompt'>;
export type EvalModel = GenerateRequest['model'];
type EvalSet = { languages: EvalLanguages; cases: readonly { id: string }[] };
export interface EvalDefinition<T extends EvalSet> {
  file: string;
  skill: ShippedSkill;
  capability?: string;
  prepare(context: { agents: Agents; skill: Skill; set: T }): Promise<
    (item: T['cases'][number]) => Promise<{
      request: EvalRequest;
      judge(this: void, text: string): string[];
      customerLanguage?: string;
    }>
  >;
}
export function defineEval<T extends EvalSet>(definition: EvalDefinition<T>) {
  return definition;
}
export const evalHash = (text: string) =>
  createHash('sha256').update(text).digest('hex');

export async function loadEvaluation<T extends EvalSet>(
  rootDir: string,
  definition: EvalDefinition<T>,
  agents: Agents,
  connection: DatabaseConnection,
) {
  const contents = await readFile(
    join(rootDir, 'ai/evals', definition.file),
    'utf8',
  );
  const set = JSON.parse(contents) as T;
  const languages = evalLanguagesOf(set);
  if (
    !set.cases.length ||
    new Set(set.cases.map((item) => item.id)).size !== set.cases.length
  )
    throw new CommandError('Eval cases must be nonempty and have unique ids.', {
      code: 'INVALID_EVAL_SET',
    });
  const skill = await readSkill(definition.skill, {
    library: agents.skills,
    connection,
  });
  return {
    set,
    skill,
    languages,
    metadata: {
      file: definition.file,
      cases: set.cases.length,
      languages,
      skillVersion: skill.version,
      skillHash: evalHash(skill.text),
      evalSetHash: evalHash(contents),
    },
  };
}

export interface EvalRunContext {
  rootDir: string;
  agents: Agents;
  connection: DatabaseConnection;
  model: EvalModel;
  runs: number;
  progress?: (id: string, attempt: number) => void;
  /** Filled in as the evaluation goes, so an unverified one keeps what it ran (`recordEvaluation`). */
  record?: EvalProgress;
}

export async function runEvaluation<T extends EvalSet>(
  context: EvalRunContext,
  definition: EvalDefinition<T>,
) {
  const { set, skill, languages, metadata } = await loadEvaluation(
    context.rootDir,
    definition,
    context.agents,
    context.connection,
  );
  const prepare = await definition.prepare({
    agents: context.agents,
    skill,
    set,
  });
  const record: EvalProgress = context.record ?? { outcomes: [] };
  record.metadata = metadata;
  record.caseIds = set.cases.map((item) => item.id);
  for (const item of set.cases) {
    const { request, judge, customerLanguage } = await prepare(item);
    const outcome = startCase(record, item.id, context.runs);
    for (let attempt = 0; attempt < context.runs; attempt += 1) {
      context.progress?.(item.id, attempt + 1);
      let found: string[];
      try {
        const { text } = await context.agents.models.gateway.generate({
          ...request,
          system: definition.capability
            ? agentRequestSystem(
                request.system,
                definition.capability,
                languages.workingLanguage,
                customerLanguage ?? languages.customerLanguage,
              )
            : request.system,
          model: context.model,
          source: 'nocosupport.eval',
          maxOutputTokens: 4000,
        });
        found = judge(text);
      } catch (error) {
        throwIfEvalModelUnavailable(error);
        // Never log provider messages or model output. Fixtures supply the judgment vocabulary.
        found = ['model-call-failed'];
      }
      addAttempt(outcome, found);
    }
  }
  const outcomes = record.outcomes;
  return {
    ...reportOf(outcomes, context.runs),
    outcomes,
    model: `${context.model.modelService}/${context.model.model}`,
    ...metadata,
  };
}
