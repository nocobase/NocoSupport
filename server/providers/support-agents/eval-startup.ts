import { investigationEval } from './eval-investigation.js';
import { problemTypeEval } from './eval-problem-type.js';
import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { openEvalDiagnostics } from './eval-diagnostics.js';
import { readSetting } from '../../support/settings.js';
import {
  assistantEval,
  followUpEval,
  nextStepEval,
  replyDraftEval,
  summaryEval,
  triageEval,
} from './eval-definitions.js';
import {
  loadEvaluation,
  runEvaluation,
  parseEvalCaseIds,
  type EvalDefinition,
  type EvalRunContext,
} from './eval-runner.js';
import type { EvalLanguages } from './eval-context.js';
import {
  DEFAULT_MIN_PASS,
  evalSetOf,
  recordEvaluation,
  sourceCommitOf,
} from './eval-record.js';

function entry<
  T extends { languages: EvalLanguages; cases: readonly { id: string }[] },
>(name: string, definition: EvalDefinition<T>) {
  return {
    name,
    evalSet: evalSetOf(definition.file),
    load: (rootDir: string, agents: Agents, connection: DatabaseConnection) =>
      loadEvaluation(rootDir, definition, agents, connection),
    run: (context: EvalRunContext) => runEvaluation(context, definition),
  };
}
export const startupEvaluations = [
  entry('triage', triageEval),
  entry('summary', summaryEval),
  entry('next-step', nextStepEval),
  entry('reply-draft', replyDraftEval),
  entry('assistant', assistantEval),
  entry('follow-up', followUpEval),
  entry('problem-type', problemTypeEval),
  entry('investigation', investigationEval),
];

export function parseStartupEvaluation(value: string) {
  if (value === '' || value === 'off') return { mode: 'off' } as const;
  if (value === 'probe') return { mode: 'probe' } as const;
  const match =
    /^run=([A-Za-z0-9_-]{1,64});runs=([1-9]|10);model=([^/\s;]+\/[^\s;]+);sets=([a-z-]+(?:,[a-z-]+)*)(?:;cases=([^;]+))?(?:;diagnostics=(synthetic))?$/u.exec(
      value,
    );
  if (!match) throw new Error('INVALID_EVAL_STARTUP');
  const sets = match[4] === 'all' ? 'all' : match[4].split(',');
  if (
    sets !== 'all' &&
    (new Set(sets).size !== sets.length ||
      sets.some(
        (name) => !startupEvaluations.some((item) => item.name === name),
      ))
  )
    throw new Error('INVALID_EVAL_STARTUP');
  const model = match[3];
  const caseIds = parseEvalCaseIds(match[5]);
  const at = model.indexOf('/');
  return {
    mode: 'run',
    id: match[1],
    runs: Number(match[2]),
    sets,
    caseIds,
    diagnostics: match[6] === 'synthetic',
    model: { modelService: model.slice(0, at), model: model.slice(at + 1) },
  } as const;
}

type Log = (data: Record<string, unknown>, event: string) => void;
/** One attempt per provider lifetime. Restart/redeploy starts a fresh attempt; no durable run markers. */
export class StartupEvaluation {
  private started = false;
  async start(
    value: string,
    deps: {
      agents: Agents;
      connection: DatabaseConnection;
      log: Log;
      rootDir?: string;
      diagnosticsDir?: string;
    },
  ) {
    if (this.started || !value || value === 'off') return;
    this.started = true;
    let id = 'probe';
    let phase = 'configuration';
    let diagnostic: Awaited<ReturnType<typeof openEvalDiagnostics>> | undefined;
    try {
      const options = parseStartupEvaluation(value);
      if (options.mode === 'off') return;
      if (options.mode === 'run') id = options.id;
      // Select before loading fixtures; unselected sets need neither files nor skills.
      // Keep registry order, as for all, regardless of the order in the option.
      const selected = startupEvaluations.filter(
        (evaluation) =>
          options.mode === 'probe' ||
          options.sets === 'all' ||
          options.sets.includes(evaluation.name),
      );
      const rootDir =
        deps.rootDir ??
        join(dirname(fileURLToPath(import.meta.url)), '../../..');
      phase = 'fixtures';
      const evaluations: ({ name: string } & Awaited<
        ReturnType<typeof loadEvaluation>
      >['metadata'])[] = [];
      for (const evaluation of selected) {
        const loaded = await evaluation.load(
          rootDir,
          deps.agents,
          deps.connection,
        );
        evaluations.push({ name: evaluation.name, ...loaded.metadata });
      }
      // Validate the entire cross-set whitelist before the first paid call or saved result.
      if (options.mode === 'run' && options.caseIds) {
        const known = evaluations.flatMap((item) => item.caseIds);
        if (
          options.caseIds.some(
            (id) => known.filter((one) => one === id).length !== 1,
          )
        )
          throw Object.assign(new Error('Unknown evaluation case id.'), {
            code: 'INVALID_EVAL_CASES',
          });
      }
      // Catalog only reads stored enabled models; it never checks with a provider.
      phase = 'catalog';
      const catalog = await deps.agents.models.gateway.catalog('chat');
      const setting = await readSetting(deps.connection, 'agent');
      deps.log(
        {
          id,
          mode: options.mode,
          agentModel: setting.values.model,
          catalog,
          evaluations,
          modelCalls: 0,
        },
        'support-eval-catalog',
      );
      if (options.mode === 'probe') {
        deps.log({ id, mode: 'probe', modelCalls: 0 }, 'support-eval-done');
        return;
      }
      const offered = catalog.services.some(
        (service) =>
          service.name === options.model.modelService &&
          service.models.some((model) => model.value === options.model.model),
      );
      if (!offered) throw new Error('EVAL_MODEL_NOT_OFFERED');
      if (options.diagnostics) {
        if (!deps.diagnosticsDir)
          throw new Error('EVAL_DIAGNOSTICS_PATH_REQUIRED');
        const file = join(deps.diagnosticsDir, `${id}-${randomUUID()}.jsonl`);
        diagnostic = await openEvalDiagnostics(file);
        deps.log({ id, file, synthetic: true }, 'support-eval-diagnostics');
      }
      phase = 'generation';
      const sourceCommit = await sourceCommitOf(rootDir);
      for (const evaluation of selected) {
        const caseIds = options.caseIds?.filter((id) =>
          evaluations
            .find((item) => item.name === evaluation.name)!
            .caseIds.includes(id),
        );
        if (caseIds?.length === 0) continue;
        // Kept on the Evaluations page like a CLI run, under this installation's run id.
        const { report } = await recordEvaluation(
          deps.connection,
          {
            evalSet: evaluation.evalSet,
            environment: `startup:${id}`,
            sourceCommit,
            model: `${options.model.modelService}/${options.model.model}`,
            runs: options.runs,
            minPass: DEFAULT_MIN_PASS,
          },
          (record) =>
            evaluation.run({
              rootDir,
              agents: deps.agents,
              connection: deps.connection,
              model: options.model,
              runs: options.runs,
              record,
              caseIds,
              diagnostic: diagnostic?.write,
            }),
        );
        // Keep log entries bounded, with no raw model responses; retain each attempt's local judgment.
        const { outcomes, ...summary } = report;
        deps.log(
          { id, evaluation: evaluation.name, report: summary },
          'support-eval-report',
        );
        for (const outcome of outcomes)
          deps.log(
            { id, evaluation: evaluation.name, outcome },
            'support-eval-case',
          );
      }
      deps.log({ id, mode: 'run' }, 'support-eval-done');
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      const failureCode =
        code === 'EVAL_MODEL_UNAVAILABLE' ||
        code === 'INVALID_EVAL_SET' ||
        code === 'INVALID_EVAL_CASES'
          ? code
          : 'evaluation-failed';
      // Provider/configuration messages can contain credentials. No raw error or stack enters operator logs.
      deps.log(
        { id, phase, status: 'unverified', reason: failureCode },
        'support-eval-failed',
      );
    } finally {
      await diagnostic?.close();
    }
  }
}
