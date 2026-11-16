import {
  ApiError,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  compareEvalRuns,
  EVAL_IDENTITY,
  EVAL_RUN_STATUSES,
  type EvalCaseOutcome,
} from '../../providers/support-agents/eval-record.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import { parseJson, toDate } from '../../support/ticket-rows.js';
import { SUPPORT_DOMAIN, str, type SupportEnv } from './shared.js';

// The results of the agents' evaluations, read only: they are run from the command line (ai/evals/README.md) and
// written by it, never started here. Read like the agents' runs, with `support.agent` `read`.

const tags = ['Agents'];

const EvalRunSummary = z
  .object({
    id: z.string(),
    evalSet: z
      .string()
      .meta({ description: 'The eval set, as its file name without `.json`.' }),
    environment: z.string(),
    sourceCommit: z.string().nullable(),
    model: z.string().meta({ description: 'As `service/model`.' }),
    skillVersion: z.string().nullable(),
    skillHash: z.string().nullable(),
    evalSetHash: z.string().nullable(),
    runs: z.number().int().meta({ description: 'Attempts per case.' }),
    cases: z.number().int(),
    minPass: z
      .number()
      .int()
      .meta({
        description: 'The gate, in percent of cases passing every attempt.',
      }),
    passOnce: z
      .number()
      .nullable()
      .meta({
        description: 'Attempts passed over attempts; null when unverified.',
      }),
    passAll: z
      .number()
      .nullable()
      .meta({
        description:
          'Cases passing every attempt over cases; null when unverified.',
      }),
    passedGate: z.boolean(),
    status: z.enum(EVAL_RUN_STATUSES),
    failureCode: z.string().nullable(),
    startedAt: z.iso.datetime(),
    finishedAt: z.iso.datetime(),
  })
  .meta({ ref: 'SupportEvalRunSummary' });

const EvalOutcome = z.object({
  id: z.string(),
  passed: z.number().int(),
  runs: z.number().int(),
  problems: z.array(z.string()),
  attempts: z.array(
    z.object({
      attempt: z.number().int(),
      problems: z.array(z.string()),
      notRun: z
        .literal(true)
        .optional()
        .meta({
          description: 'An attempt an unverified evaluation never ran.',
        }),
    }),
  ),
});

const EvalComparison = z.object({
  previous: EvalRunSummary,
  comparable: z
    .boolean()
    .meta({
      description:
        'False when the model, skill version, skill or eval set differs.',
    }),
  differences: z.array(z.enum(EVAL_IDENTITY)),
  passAllChange: z.number().nullable(),
  passOnceChange: z.number().nullable(),
  newlyFailing: z
    .array(z.string())
    .meta({
      description: 'Cases that passed every attempt before and fail now.',
    }),
  fixed: z
    .array(z.string())
    .meta({
      description: 'Cases that failed before and pass every attempt now.',
    }),
});

const EvalRunDetail = EvalRunSummary.extend({
  outcomes: z.array(EvalOutcome),
  comparison: EvalComparison.nullable().meta({
    description:
      'Against the evaluation of the same set before this one; null for the first.',
  }),
}).meta({ ref: 'SupportEvalRun' });

const EvalSetHistory = z.object({
  evalSet: z.string(),
  runs: z
    .array(EvalRunSummary)
    .meta({ description: 'Newest first; the first is the latest.' }),
});

const SUMMARY_COLUMNS = [
  'id',
  'evalSet',
  'environment',
  'sourceCommit',
  'model',
  'skillVersion',
  'skillHash',
  'evalSetHash',
  'runs',
  'cases',
  'minPass',
  'passOnce',
  'passAll',
  'passedGate',
  'status',
  'failureCode',
  'startedAt',
  'finishedAt',
] as const;

type Row = Record<string, unknown>;
const nullableStr = (value: unknown) =>
  value === null || value === undefined ? null : str(value);
const nullableNumber = (value: unknown) =>
  value === null || value === undefined ? null : Number(value);

function summaryOf(row: Row): z.infer<typeof EvalRunSummary> {
  return {
    id: str(row.id),
    evalSet: str(row.evalSet),
    environment: str(row.environment),
    sourceCommit: nullableStr(row.sourceCommit),
    model: str(row.model),
    skillVersion: nullableStr(row.skillVersion),
    skillHash: nullableStr(row.skillHash),
    evalSetHash: nullableStr(row.evalSetHash),
    runs: Number(row.runs),
    cases: Number(row.cases),
    minPass: Number(row.minPass),
    passOnce: nullableNumber(row.passOnce),
    passAll: nullableNumber(row.passAll),
    // SQLite answers 0 or 1.
    passedGate: Boolean(row.passedGate),
    status: str(row.status) as z.infer<typeof EvalRunSummary>['status'],
    failureCode: nullableStr(row.failureCode),
    startedAt: toDate(row.startedAt)!.toISOString(),
    finishedAt: toDate(row.finishedAt)!.toISOString(),
  };
}

const outcomesOf = (row: Row) =>
  parseJson<EvalCaseOutcome[]>(row.outcomes) ?? [];

export function evalRunRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();
  const readAgents: MiddlewareHandler<SupportEnv> = async (c, next) => {
    await c.get('authz').require({
      resource: { type: 'settings', id: AGENT_SETTINGS },
      action: 'read',
    });
    return next();
  };

  routes.get(
    '/supportEvalRuns',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      tags,
      summary: 'List the evaluations by eval set',
      operationId: 'listSupportEvalRuns',
      description: `Every eval set that has been evaluated, the most recently evaluated first, each with its evaluations newest first and without their cases. Evaluations are run from the command line, never through the API. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(z.array(EvalSetHistory)),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const rows = await root()
        .query.selectFrom('supportEvalRuns')
        .select([...SUMMARY_COLUMNS])
        .orderBy('startedAt', 'desc')
        .orderBy('id', 'desc')
        .execute();
      const sets = new Map<string, z.infer<typeof EvalRunSummary>[]>();
      for (const row of rows) {
        const summary = summaryOf(row);
        const runs = sets.get(summary.evalSet) ?? [];
        runs.push(summary);
        sets.set(summary.evalSet, runs);
      }
      return c.json({
        data: [...sets].map(([evalSet, runs]) => ({ evalSet, runs })),
      });
    },
  );

  routes.get(
    '/supportEvalRuns/:runId',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      tags,
      summary: 'Read an evaluation',
      operationId: 'getSupportEvalRun',
      description: `Every case with every attempt and the problems it was judged to have, and the comparison with the evaluation of the same set before it. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(EvalRunDetail),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', z.object({ runId: z.string().min(1).max(36) })),
    async (c) => {
      const { runId } = c.req.valid('param');
      const row = await root()
        .query.selectFrom('supportEvalRuns')
        .selectAll()
        .where('id', '=', runId)
        .executeTakeFirst();
      if (!row)
        throw new ApiError({
          status: 'NOT_FOUND',
          reason: 'EVAL_RUN_NOT_FOUND',
          domain: SUPPORT_DOMAIN,
          message: 'The evaluation does not exist.',
        });
      // The one before it: started earlier, or at the same moment with a smaller id, as the list orders them.
      const previous = await root()
        .query.selectFrom('supportEvalRuns')
        .selectAll()
        .where('evalSet', '=', row.evalSet)
        .where((eb) =>
          eb.or([
            eb('startedAt', '<', row.startedAt),
            eb.and([
              eb('startedAt', '=', row.startedAt),
              eb('id', '<', row.id),
            ]),
          ]),
        )
        .orderBy('startedAt', 'desc')
        .orderBy('id', 'desc')
        .limit(1)
        .executeTakeFirst();
      const current = summaryOf(row);
      const outcomes = outcomesOf(row);
      return c.json({
        data: {
          ...current,
          outcomes,
          comparison: previous
            ? {
                previous: summaryOf(previous),
                ...compareEvalRuns(
                  { ...current, outcomes },
                  { ...summaryOf(previous), outcomes: outcomesOf(previous) },
                ),
              }
            : null,
        },
      });
    },
  );

  return routes;
}
