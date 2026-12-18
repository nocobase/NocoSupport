// Every eval set this application ships, and the one way to evaluate one: `evaluateSet`, which its command and the
// Evaluations page both call. Cases, judgments and the gate are the sets' own (ai/evals/); nothing here changes them.

import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  customerReplyEval,
  groupBriefEval,
  groupingEval,
  insightEval,
  loadCaseEvaluation,
  translationEval,
  runCaseEvaluation,
  type CaseEvalDefinition,
} from './eval-cases.js';
import type { EvalLanguages } from './eval-context.js';
import {
  assistantEval,
  nextStepEval,
  replyDraftEval,
  triageEval,
} from './eval-definitions.js';
import type { EvalDiagnostic } from './eval-diagnostics.js';
import { investigationEval } from './eval-investigation.js';
import { evalSetOf, recordEvaluation, sourceCommitOf } from './eval-record.js';
import {
  loadEvaluation,
  runEvaluation,
  selectEvalCases,
  type EvalDefinition,
  type EvalModel,
  type EvalRunContext,
} from './eval-runner.js';
import type { ShippedSkill, Skill } from './skills.js';

/** Where `ai/evals/` is, in a checkout and in the built application alike (`scripts/copy-ai.mjs`). */
export const EVAL_ROOT_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
);

/** A set as it stands now: its cases, and the hashes and skill version an evaluation of it would be recorded with. */
export interface LoadedEvalSet {
  readonly set: { readonly cases: readonly { readonly id: string }[] };
  readonly metadata: {
    readonly skillVersion: string;
    readonly skillHash: string;
    readonly evalSetHash: string;
  };
}

export interface EvalSetReport {
  readonly runs: number;
  readonly cases: number;
  readonly passAll: number;
  readonly passOnce: number;
  readonly model: string;
  readonly skillVersion: string;
  readonly skillHash: string;
  readonly evalSetHash: string;
  readonly outcomes: readonly {
    readonly id: string;
    readonly passed: number;
    readonly runs: number;
    readonly problems: readonly string[];
    readonly attempts: readonly {
      readonly attempt: number;
      readonly problems: readonly string[];
    }[];
  }[];
}

export interface EvalSetEntry<R extends EvalSetReport = EvalSetReport> {
  /** The set's file name without `.json`, as its records name it. */
  readonly name: string;
  readonly file: string;
  readonly skill: ShippedSkill;
  /** `skill`, when given, is the skill as `readSkill` reads it now, read beforehand with others (`readSkills`). */
  load(
    rootDir: string,
    agents: Agents,
    connection: DatabaseConnection,
    skill?: Skill,
  ): Promise<LoadedEvalSet>;
  run(context: EvalRunContext): Promise<R>;
}

function ticketSet<
  T extends { languages?: EvalLanguages; cases: readonly { id: string }[] },
>(definition: EvalDefinition<T>) {
  return {
    name: evalSetOf(definition.file),
    file: definition.file,
    skill: definition.skill,
    load: (
      rootDir: string,
      agents: Agents,
      connection: DatabaseConnection,
      skill?: Skill,
    ) => loadEvaluation(rootDir, definition, agents, connection, skill),
    run: (context: EvalRunContext) => runEvaluation(context, definition),
  };
}

function caseSet(definition: CaseEvalDefinition) {
  return {
    name: evalSetOf(definition.file),
    file: definition.file,
    skill: definition.skill,
    load: (
      rootDir: string,
      agents: Agents,
      connection: DatabaseConnection,
      skill?: Skill,
    ) => loadCaseEvaluation(rootDir, definition, agents, connection, skill),
    run: (context: EvalRunContext) => runCaseEvaluation(context, definition),
  };
}

export const triageSet = ticketSet(triageEval);
export const ticketBriefSet = ticketSet(nextStepEval);
export const replyDraftSet = ticketSet(replyDraftEval);
export const assistantSet = ticketSet(assistantEval);
export const investigationSet = ticketSet(investigationEval);
export const autoReplySet = caseSet(customerReplyEval);
export const groupingSet = caseSet(groupingEval);
export const groupBriefSet = caseSet(groupBriefEval);
export const insightSet = caseSet(insightEval);
export const translationSet = caseSet(translationEval);

/** In the order the page lists them and a batch started from it runs them. */
export const EVAL_SETS: readonly EvalSetEntry[] = [
  triageSet,
  groupingSet,
  groupBriefSet,
  investigationSet,
  ticketBriefSet,
  // The two that write to a customer side by side, read with the same rules for doing so.
  replyDraftSet,
  autoReplySet,
  translationSet,
  assistantSet,
  insightSet,
];

export const EVAL_SET_NAMES = EVAL_SETS.map((entry) => entry.name) as [
  string,
  ...string[],
];

export const evalSetNamed = (name: string) =>
  EVAL_SETS.find((entry) => entry.name === name);

export interface EvaluateSetOptions {
  readonly rootDir: string;
  readonly agents: Agents;
  readonly connection: DatabaseConnection;
  /** Null when none is chosen: the evaluation is recorded as unverified and `missing` (`NO_MODEL`) is thrown. */
  readonly model: EvalModel | null;
  readonly missing?: unknown;
  readonly runs: number;
  readonly minPass: number;
  readonly environment: string;
  readonly startedById?: string | null;
  /** The record's id; a new one by default. */
  readonly id?: string;
  readonly caseIds?: readonly string[];
  readonly diagnostic?: (value: EvalDiagnostic) => Promise<void>;
  readonly progress?: EvalRunContext['progress'];
  /** Runs in one transaction with the record's write (`recordEvaluation`'s `claim`). */
  readonly claim?: (connection: DatabaseConnection) => Promise<void>;
  /** The set as the caller already read it, so it is not read twice. */
  readonly loaded?: LoadedEvalSet;
}

/**
 * Evaluates one set and records what it came to (`recordEvaluation`): the record is written and the report returned,
 * or, unverified, written and the failure thrown again. Below the gate is a result like any other; the caller decides
 * what it means (the commands fail with `EVAL_BELOW_GATE`).
 */
export async function evaluateSet<R extends EvalSetReport>(
  entry: EvalSetEntry<R>,
  options: EvaluateSetOptions,
) {
  const loaded =
    options.loaded ??
    (await entry.load(options.rootDir, options.agents, options.connection));
  const selected = selectEvalCases(loaded.set.cases, options.caseIds);
  const { model } = options;
  return recordEvaluation(
    options.connection,
    {
      id: options.id,
      evalSet: entry.name,
      environment: options.environment,
      sourceCommit: await sourceCommitOf(options.rootDir),
      model: model ? `${model.modelService}/${model.model}` : null,
      runs: options.runs,
      minPass: options.minPass,
      startedById: options.startedById,
      claim: options.claim,
    },
    async (record) => {
      if (!model) {
        // Nothing runs, but the record still names every case and what it would have evaluated.
        record.metadata = loaded.metadata;
        record.caseIds = selected.map((item) => item.id);
        throw options.missing;
      }
      return entry.run({
        rootDir: options.rootDir,
        agents: options.agents,
        connection: options.connection,
        model,
        runs: options.runs,
        record,
        caseIds: options.caseIds,
        diagnostic: options.diagnostic,
        progress: options.progress,
      });
    },
  );
}
