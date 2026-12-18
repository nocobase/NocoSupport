import { CommandError } from '@nocobase/app-cli';
import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { reportOf } from './eval.js';
import {
  evaluatedVersion,
  readSkill,
  type Skill,
  type ShippedSkill,
} from './skills.js';
import { agentRequestSystem } from './request-system.js';
import { mostOutputTokens } from './output-limits.js';
import { addAttempt, startCase, type EvalProgress } from './eval-record.js';
import type { EvalDiagnostic, ParseDiagnostic } from './eval-diagnostics.js';
import {
  evalLanguagesOf,
  throwIfEvalModelUnavailable,
  type EvalLanguages,
} from './eval-context.js';

type GenerateRequest = Parameters<Agents['models']['gateway']['generate']>[0];
export type EvalRequest = Pick<GenerateRequest, 'system' | 'prompt'>;
export type EvalModel = GenerateRequest['model'];
type EvalSet = { languages?: EvalLanguages; cases: readonly { id: string }[] };
export interface EvalDefinition<T extends EvalSet> {
  file: string;
  skill: ShippedSkill;
  capability?: string;
  prepare(context: { agents: Agents; skill: Skill; set: T }): Promise<
    (item: T['cases'][number]) => Promise<{
      request: EvalRequest;
      judge(this: void, text: string): string[];
      diagnose?(this: void, text: string): ParseDiagnostic;
      customerLanguage?: string;
    }>
  >;
}
export function defineEval<T extends EvalSet>(definition: EvalDefinition<T>) {
  return definition;
}
export const evalHash = (text: string) =>
  createHash('sha256').update(text).digest('hex');

export function parseEvalCaseIds(value: string | undefined) {
  if (value === undefined) return undefined;
  const ids = value.split(',');
  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*(?:,[a-z0-9]+(?:-[a-z0-9]+)*)*$/u.test(value) ||
    new Set(ids).size !== ids.length
  )
    throw new CommandError('Invalid evaluation case ids.', {
      code: 'INVALID_EVAL_CASES',
    });
  return ids;
}

export function selectEvalCases<T extends { id: string }>(
  cases: readonly T[],
  ids?: readonly string[],
): readonly T[] {
  if (!ids) return cases;
  if (
    !ids.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !cases.some((item) => item.id === id))
  )
    throw new CommandError('Unknown evaluation case id.', {
      code: 'INVALID_EVAL_CASES',
    });
  return cases.filter((item) => ids.includes(item.id));
}

export async function loadEvaluation<T extends EvalSet>(
  rootDir: string,
  definition: EvalDefinition<T>,
  agents: Agents,
  connection: DatabaseConnection,
  /** The skill as `readSkill` reads it, when already read. */
  preread?: Skill,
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
  const skill =
    preread ??
    (await readSkill(definition.skill, {
      library: agents.skills,
      connection,
    }));
  return {
    set,
    skill,
    languages,
    metadata: {
      file: definition.file,
      cases: set.cases.length,
      languages,
      skillVersion: evaluatedVersion(skill),
      skillHash: evalHash(skill.text),
      evalSetHash: evalHash(contents),
      caseIds: set.cases.map((item) => item.id),
    },
  };
}

export interface EvalRunContext {
  rootDir: string;
  agents: Agents;
  connection: DatabaseConnection;
  model: EvalModel;
  runs: number;
  /**
   * Called before every attempt, awaited. Whatever it throws stops the evaluation there, outside the attempt: an
   * evaluation started from the page is cancelled this way (`EVAL_CANCELLED`), and, like a command interrupted, is not
   * recorded.
   */
  progress?: (id: string, attempt: number) => void | Promise<void>;
  /** Filled in as the evaluation goes, so an unverified one keeps what it ran (`recordEvaluation`). */
  record?: EvalProgress;
  caseIds?: readonly string[];
  diagnostic?: (value: EvalDiagnostic) => Promise<void>;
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
  const cases = selectEvalCases(set.cases, context.caseIds);
  const prepare = await definition.prepare({
    agents: context.agents,
    skill,
    set,
  });
  const record: EvalProgress = context.record ?? { outcomes: [] };
  record.metadata = metadata;
  record.caseIds = cases.map((item) => item.id);
  for (const item of cases) {
    const { request, judge, diagnose, customerLanguage } = await prepare(item);
    const generation = {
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
      // As much room as the product gives the capability, or an answer it gives in full is cut off here.
      maxOutputTokens: mostOutputTokens(definition.capability),
    };
    const outcome = startCase(record, item.id, context.runs);
    for (let attempt = 0; attempt < context.runs; attempt += 1) {
      await context.progress?.(item.id, attempt + 1);
      let found: string[];
      let response:
        | Awaited<ReturnType<Agents['models']['gateway']['generate']>>
        | undefined;
      let parse: ParseDiagnostic;
      let unavailable: Error | undefined;
      try {
        response = await context.agents.models.gateway.generate(generation);
        parse = { stage: 'judgment', errors: [] };
        found = judge(response.text);
        if (context.diagnostic && diagnose) parse = diagnose(response.text);
      } catch (error) {
        try {
          throwIfEvalModelUnavailable(error);
        } catch (failure) {
          unavailable =
            failure instanceof Error
              ? failure
              : new Error('EVAL_MODEL_UNAVAILABLE');
        }
        // Never log provider messages or model output. Fixtures supply the judgment vocabulary.
        found = ['model-call-failed'];
        parse = {
          stage: response ? 'parser' : 'generation',
          errors: [
            { path: [], code: response ? 'parser-threw' : 'model-call-failed' },
          ],
        };
      }
      if (context.diagnostic)
        await context.diagnostic({
          schemaVersion: 1,
          file: definition.file,
          caseId: item.id,
          attempt: attempt + 1,
          metadata,
          input: item,
          inputHash: evalHash(JSON.stringify(item)),
          request: generation,
          requestHash: evalHash(JSON.stringify(generation)),
          response: response?.text ?? null,
          outputCharacters: response?.text.length ?? 0,
          parse,
          problems: found,
          // Only allowlisted gateway metadata: no headers, provider errors or arbitrary response fields.
          // This gateway's generate() exposes text only; never invent usage or finish reasons.
          finishReason: null,
          usage: null,
        });
      if (unavailable) throw unavailable;
      addAttempt(outcome, found);
    }
  }
  const outcomes = record.outcomes;
  return {
    ...reportOf(outcomes, context.runs),
    outcomes,
    model: `${context.model.modelService}/${context.model.model}`,
    ...metadata,
    cases: cases.length,
    selectedCaseIds: cases.map((item) => item.id),
  };
}
