import {
  ApiError,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import {
  caseStateOf,
  compareEvalRuns,
  EVAL_IDENTITY,
  EVAL_RUN_STATUSES,
  type EvalCaseOutcome,
} from '../../providers/support-agents/eval-record.js';
import {
  EVAL_JOB_STATES,
  EvalSetRunning,
  type EvalJob as EvalJobRow,
  type EvalJobs,
} from '../../providers/support-agents/eval-jobs.js';
import {
  EVAL_ROOT_DIR,
  EVAL_SET_NAMES,
  EVAL_SETS,
  evalSetNamed,
} from '../../providers/support-agents/eval-sets.js';
import {
  CUSTOMER_FACING_SKILLS,
  CUSTOMER_VOICE,
  readSkills,
  type Skill,
} from '../../providers/support-agents/skills.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import { parseJson, toDate } from '../../support/ticket-rows.js';
import {
  ListMeta,
  Page,
  PageSize,
  SUPPORT_DOMAIN,
  str,
  userIdOf,
  userNames,
  type SupportEnv,
  type UserRef,
} from './shared.js';

// The agents' evaluations: their results, the eval sets they run, and the ones started from the Evaluations page. Read
// like the agents' runs, with `support.agent` `read`. Starting or cancelling one calls for `support.agent` `evaluate`:
// it calls the real model and is charged. They run through the same `evaluateSet` as the commands
// (ai/evals/README.md), which record what they came to the same way.

const tags = ['Agents'];

const Person = z.object({ id: z.string(), name: z.string() });

const EvalRunSummary = z
  .object({
    id: z.string(),
    evalSet: z
      .string()
      .meta({ description: 'The eval set, as its file name without `.json`.' }),
    environment: z.string(),
    sourceCommit: z.string().nullable(),
    model: z.string().nullable().meta({
      description: 'As `service/model`; null when none was chosen (NO_MODEL).',
    }),
    skillVersion: z.string().nullable(),
    skillHash: z.string().nullable(),
    evalSetHash: z.string().nullable(),
    runs: z.number().int().meta({ description: 'Attempts per case.' }),
    cases: z.number().int(),
    minPass: z.number().int().meta({
      description: 'The gate, in percent of cases passing every attempt.',
    }),
    passOnce: z.number().nullable().meta({
      description: 'Attempts passed over attempts; null when unverified.',
    }),
    passAll: z.number().nullable().meta({
      description:
        'Cases passing every attempt over cases; null when unverified.',
    }),
    passedGate: z.boolean(),
    status: z.enum(EVAL_RUN_STATUSES),
    failureCode: z.string().nullable(),
    startedAt: z.iso.datetime(),
    finishedAt: z.iso.datetime(),
    startedBy: Person.nullable().meta({
      description:
        'Who started it from the Evaluations page; null when it ran from the command line or at startup.',
    }),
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
      notRun: z.literal(true).optional().meta({
        description: 'An attempt an unverified evaluation never ran.',
      }),
    }),
  ),
});

const EvalComparison = z.object({
  previous: EvalRunSummary,
  comparable: z.boolean().meta({
    description:
      'False when the model, skill version, skill or eval set differs.',
  }),
  differences: z.array(z.enum(EVAL_IDENTITY)),
  passAllChange: z.number().nullable(),
  passOnceChange: z.number().nullable(),
  newlyFailing: z.array(z.string()).meta({
    description: 'Cases that passed every attempt before and fail now.',
  }),
  fixed: z.array(z.string()).meta({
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

/** How many of a set's evaluations the list answers with it; the rest are read a page at a time. */
const RECENT_RUNS = 5;

const EvalSetHistory = z.object({
  evalSet: z.string(),
  runs: z.array(EvalRunSummary).meta({
    description: `The latest ${RECENT_RUNS}, newest first; the first is the latest.`,
  }),
  total: z.number().int().meta({
    description:
      'How many evaluations the set has in all; the rest are read from `GET /supportEvalSets/{evalSet}/runs`.',
  }),
});

const EvalSetInfo = z
  .object({
    evalSet: z.enum(EVAL_SET_NAMES),
    file: z.string(),
    skill: z.string().meta({ description: 'The skill it evaluates.' }),
    cases: z.number().int(),
    evalSetHash: z.string(),
    skillHash: z.string(),
    skillVersion: z.string().meta({
      description:
        'The skill as runs follow it now: `v<n>` from the library, else the shipped file; with the skills read after it (`withSkills`), their versions joined by `+` (`v8+v3`), as an evaluation records it.',
    }),
    withSkills: z
      .array(z.object({ skill: z.string(), version: z.string() }))
      .meta({
        description:
          'Skills read after it and evaluated with it, each as runs follow it now: `customer-voice`, the rules for writing to a customer, for a skill that writes to one. `skillHash` is of their texts together.',
      }),
  })
  .meta({ ref: 'SupportEvalSet' });

const CaseState = z.enum(['passed', 'failed', 'notRun']);

const EvalSetDetail = EvalSetInfo.extend({
  shared: z.record(z.string(), z.unknown()).meta({
    description:
      'What every case of the set is given besides its own input, such as its languages, tags or sources.',
  }),
  recentRuns: z
    .array(EvalRunSummary)
    .meta({ description: 'Its latest evaluations, newest first, at most 5.' }),
  items: z.array(
    z.object({
      id: z.string(),
      input: z.record(z.string(), z.unknown()).meta({
        description:
          'The case as the set holds it, without its id and expectation.',
      }),
      expect: z.record(z.string(), z.unknown()),
      results: z.array(CaseState.nullable()).meta({
        description:
          'The case in each of `recentRuns`, in their order; null where that evaluation did not have it.',
      }),
    }),
  ),
}).meta({ ref: 'SupportEvalSetDetail' });

const EvalJob = z
  .object({
    evalSet: z.enum(EVAL_SET_NAMES),
    id: z.string().meta({
      description: 'The evaluation record it is written under when it ends.',
    }),
    batchId: z.string(),
    model: z.string(),
    runs: z.number().int(),
    startedBy: Person.nullable(),
    createdAt: z.iso.datetime(),
    startedAt: z.iso.datetime().nullable(),
    done: z.number().int().meta({ description: 'Model calls made so far.' }),
    total: z
      .number()
      .int()
      .meta({ description: 'Model calls it makes: cases × runs.' }),
    state: z.enum(EVAL_JOB_STATES).meta({
      description:
        '`interrupted` when its batch stopped moving for 15 minutes: its process stopped, and it may be started again.',
    }),
  })
  .meta({ ref: 'SupportEvalJob' });

const StartEvalJobs = z.object({
  sets: z
    .array(z.enum(EVAL_SET_NAMES))
    .min(1)
    .refine((sets) => new Set(sets).size === sets.length, {
      message: 'Each set once.',
    }),
  model: z
    .string()
    .max(255)
    .regex(/^[^/\s]+\/[^\s]+$/u)
    .meta({ description: 'The model as `service/model`.' }),
  runs: z.number().int().min(1).max(10).default(3),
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
  'startedById',
] as const;

type Row = Record<string, unknown>;
const nullableStr = (value: unknown) =>
  value === null || value === undefined ? null : str(value);
const nullableNumber = (value: unknown) =>
  value === null || value === undefined ? null : Number(value);

type Names = ReadonlyMap<string, UserRef>;

/** Who started it, when someone did: by name, or by id alone for an account that is gone. */
const personOf = (names: Names, id: unknown) =>
  id === null || id === undefined
    ? null
    : (names.get(str(id)) ?? { id: str(id), name: str(id) });

function summaryOf(row: Row, names: Names): z.infer<typeof EvalRunSummary> {
  return {
    id: str(row.id),
    evalSet: str(row.evalSet),
    environment: str(row.environment),
    sourceCommit: nullableStr(row.sourceCommit),
    model: nullableStr(row.model),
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
    startedBy: personOf(names, row.startedById),
  };
}

const outcomesOf = (row: Row) =>
  parseJson<EvalCaseOutcome[]>(row.outcomes) ?? [];

export function evalRunRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
  agents: () => Agents,
  jobs: () => EvalJobs,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();
  const readAgents: MiddlewareHandler<SupportEnv> = async (c, next) => {
    await c.get('authz').require({
      resource: { type: 'resource', id: AGENT_SETTINGS },
      action: 'read',
    });
    return next();
  };
  const evaluate: MiddlewareHandler<SupportEnv> = async (c, next) => {
    await c.get('authz').require({
      resource: { type: 'resource', id: AGENT_SETTINGS },
      action: 'evaluate',
    });
    return next();
  };
  const withPeople = async (list: readonly EvalJobRow[]) => {
    const names = await userNames(
      database,
      list.map((job) => job.startedById),
    );
    return list.map(({ startedById, ...job }) => ({
      ...job,
      startedBy: personOf(names, startedById),
    }));
  };
  const infoOf = async (name: string, skill?: Skill) => {
    const entry = evalSetNamed(name)!;
    const loaded = await entry.load(EVAL_ROOT_DIR, agents(), root(), skill);
    return {
      loaded,
      info: {
        evalSet: entry.name,
        file: entry.file,
        skill: entry.skill,
        cases: loaded.set.cases.length,
        evalSetHash: loaded.metadata.evalSetHash,
        skillHash: loaded.metadata.skillHash,
        skillVersion: loaded.metadata.skillVersion,
        // `skillVersion` is what an evaluation records (`v8+v3`): its parts after the first are these skills'.
        withSkills: CUSTOMER_FACING_SKILLS.has(entry.skill)
          ? [
              {
                skill: CUSTOMER_VOICE,
                version: loaded.metadata.skillVersion.split('+')[1] ?? '',
              },
            ]
          : [],
      },
    };
  };

  routes.get(
    '/supportEvalRuns',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List the evaluations by eval set',
      operationId: 'listSupportEvalRuns',
      description: `Every eval set that has been evaluated, the most recently evaluated first, each with its latest ${RECENT_RUNS} evaluations newest first, without their cases, and how many it has in all. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(z.array(EvalSetHistory)),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      // Two queries however many evaluations there are: how many each set has, then the latest few of each set, each
      // set's by its own limited subquery (as `server/support/ai-state.ts` reads the latest runs of a capability), so
      // that the rest are never read. The sets are few: the ones shipped, and any retired that kept its results.
      const counts = await root()
        .query.selectFrom('supportEvalRuns')
        .select((eb) => ['evalSet', eb.fn.countAll<number>().as('total')])
        .groupBy('evalSet')
        .execute();
      if (!counts.length) return c.json({ data: [] });
      const rows = await root()
        .query.selectFrom('supportEvalRuns')
        .select([...SUMMARY_COLUMNS])
        // Each set's latest: no RECENT_RUNS-th newer run of its set exists, rather than `id in (… limit n)`, which
        // MySQL refuses.
        .where((eb) =>
          eb.not(
            eb.exists(
              eb
                .selectFrom('supportEvalRuns as newer')
                .select('newer.id')
                .whereRef('newer.evalSet', '=', 'supportEvalRuns.evalSet')
                .where((inner) =>
                  inner.or([
                    inner(
                      'newer.startedAt',
                      '>',
                      inner.ref('supportEvalRuns.startedAt'),
                    ),
                    inner.and([
                      inner(
                        'newer.startedAt',
                        '=',
                        inner.ref('supportEvalRuns.startedAt'),
                      ),
                      inner('newer.id', '>', inner.ref('supportEvalRuns.id')),
                    ]),
                  ]),
                )
                .orderBy('newer.id')
                .limit(1)
                .offset(RECENT_RUNS - 1),
            ),
          ),
        )
        .orderBy('startedAt', 'desc')
        .orderBy('id', 'desc')
        .execute();
      const names = await userNames(
        database,
        rows.map((row) => row.startedById),
      );
      const totals = new Map(
        counts.map((row) => [str(row.evalSet), Number(row.total)]),
      );
      const sets = new Map<string, z.infer<typeof EvalRunSummary>[]>();
      for (const row of rows) {
        const summary = summaryOf(row, names);
        const runs = sets.get(summary.evalSet) ?? [];
        runs.push(summary);
        sets.set(summary.evalSet, runs);
      }
      return c.json({
        data: [...sets].map(([evalSet, runs]) => ({
          evalSet,
          runs,
          total: totals.get(evalSet) ?? runs.length,
        })),
      });
    },
  );

  routes.get(
    '/supportEvalRuns/:runId',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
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
      const names = await userNames(database, [
        row.startedById,
        previous?.startedById,
      ]);
      const current = summaryOf(row, names);
      const outcomes = outcomesOf(row);
      return c.json({
        data: {
          ...current,
          outcomes,
          comparison: previous
            ? {
                previous: summaryOf(previous, names),
                ...compareEvalRuns(
                  { ...current, outcomes },
                  {
                    ...summaryOf(previous, names),
                    outcomes: outcomesOf(previous),
                  },
                ),
              }
            : null,
        },
      });
    },
  );

  routes.get(
    '/supportEvalSets',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List the eval sets',
      operationId: 'listSupportEvalSets',
      description: `Every eval set this application ships, in the order they run, each with its number of cases, its hash and the version of the skill it evaluates as runs follow it now: what an evaluation started now would be recorded with. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(z.array(EvalSetInfo)),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      // Every set's skill read together, rather than each set reading its own.
      const skills = await readSkills(
        EVAL_SETS.map((entry) => entry.skill),
        { library: agents().skills, connection: root() },
      );
      return c.json({
        data: await Promise.all(
          EVAL_SETS.map(
            async (entry) =>
              (await infoOf(entry.name, skills.get(entry.skill))).info,
          ),
        ),
      });
    },
  );

  routes.get(
    '/supportEvalSets/:evalSet/runs',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: "List an eval set's evaluations",
      operationId: 'listSupportEvalSetRuns',
      description: `Every evaluation of one eval set, newest first and without their cases, a page at a time: the history the list of sets gives only the start of. A set this version no longer ships keeps its evaluations and is read the same; a name nothing was evaluated under answers an empty list. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': listResponse(EvalRunSummary, ListMeta),
        ...apiErrorResponses,
      },
    }),
    // Not held to the sets this version ships: a retired set's evaluations are still read.
    apiValidator(
      'param',
      z.object({ evalSet: z.string().regex(/^[a-z0-9-]{1,64}$/u) }),
    ),
    apiValidator('query', z.object({ page: Page, pageSize: PageSize })),
    async (c) => {
      const { evalSet } = c.req.valid('param');
      const { page, pageSize } = c.req.valid('query');
      const [count, rows] = await Promise.all([
        root()
          .query.selectFrom('supportEvalRuns')
          .select((eb) => [eb.fn.countAll<number>().as('total')])
          .where('evalSet', '=', evalSet)
          .executeTakeFirst(),
        root()
          .query.selectFrom('supportEvalRuns')
          .select([...SUMMARY_COLUMNS])
          .where('evalSet', '=', evalSet)
          .orderBy('startedAt', 'desc')
          .orderBy('id', 'desc')
          .limit(pageSize)
          .offset((page - 1) * pageSize)
          .execute(),
      ]);
      const names = await userNames(
        database,
        rows.map((row) => row.startedById),
      );
      return c.json({
        data: rows.map((row) => summaryOf(row, names)),
        meta: { page, pageSize, total: Number(count?.total ?? 0) },
      });
    },
  );

  routes.get(
    '/supportEvalSets/:evalSet',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Read an eval set',
      operationId: 'getSupportEvalSet',
      description: `Every case of the set, its input and what is expected of it, and how it did in the set's latest evaluations. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(EvalSetDetail),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', z.object({ evalSet: z.enum(EVAL_SET_NAMES) })),
    async (c) => {
      const { evalSet } = c.req.valid('param');
      const { info, loaded } = await infoOf(evalSet);
      const recent = await root()
        .query.selectFrom('supportEvalRuns')
        .selectAll()
        .where('evalSet', '=', evalSet)
        .orderBy('startedAt', 'desc')
        .orderBy('id', 'desc')
        .limit(5)
        .execute();
      const names = await userNames(
        database,
        recent.map((row) => row.startedById),
      );
      const states = recent.map(
        (row) =>
          new Map(outcomesOf(row).map((item) => [item.id, caseStateOf(item)])),
      );
      const { cases, ...shared } = loaded.set as {
        cases: readonly Record<string, unknown>[];
      } & Record<string, unknown>;
      return c.json({
        data: {
          ...info,
          shared,
          recentRuns: recent.map((row) => summaryOf(row, names)),
          items: cases.map(({ id, expect, ...input }) => ({
            id: str(id),
            input,
            expect: (expect ?? {}) as Record<string, unknown>,
            results: states.map((state) => state.get(str(id)) ?? null),
          })),
        },
      });
    },
  );

  routes.get(
    '/supportEvalJobs',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List the evaluations under way',
      operationId: 'listSupportEvalJobs',
      description: `The evaluations started from the Evaluations page that are queued or running, in the order they were started, with how many of their model calls are made. One ends by leaving this list, its result among the evaluations. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(z.array(EvalJob)),
        ...apiErrorResponses,
      },
    }),
    async (c) => c.json({ data: await withPeople(await jobs().list()) }),
  );

  routes.post(
    '/supportEvalJobs',
    authenticate,
    authorization,
    evaluate,
    describeRoute({
      tags,
      summary: 'Start evaluations',
      operationId: 'startSupportEvalJobs',
      description: `Evaluates the sets on the model, one after another in the background, each case \`runs\` times, as the eval commands do: it calls the real model, cases × runs times, and is charged. Each is recorded when it ends with environment \`page\` and who started it. Refused with \`EVAL_SET_RUNNING\`, starting none, while one of the sets is queued or running. Requires \`${AGENT_SETTINGS}\` \`evaluate\`.`,
      responses: {
        '200': dataResponse(z.array(EvalJob)),
        ...apiErrorResponses,
      },
    }),
    apiValidator('json', StartEvalJobs),
    async (c) => {
      const input = c.req.valid('json');
      // Refused here rather than when its turn comes: only a model that is on.
      const catalog = await agents().models.gateway.catalog('chat');
      const slash = input.model.indexOf('/');
      const offered = catalog.services.some(
        (service) =>
          service.name === input.model.slice(0, slash) &&
          service.models.some(
            (model) => model.value === input.model.slice(slash + 1),
          ),
      );
      if (!offered)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'EVAL_MODEL_NOT_OFFERED',
          domain: SUPPORT_DOMAIN,
          message: 'The model is not one that is on.',
          fieldViolations: [
            { field: 'model', description: 'Choose a model that is on.' },
          ],
        });
      try {
        return c.json({
          data: await withPeople(
            await jobs().start({ ...input, startedById: userIdOf(c) }),
          ),
        });
      } catch (error) {
        if (!(error instanceof EvalSetRunning)) throw error;
        throw new ApiError({
          status: 'ALREADY_EXISTS',
          reason: 'EVAL_SET_RUNNING',
          domain: SUPPORT_DOMAIN,
          message: 'An evaluation of this set is already queued or running.',
          metadata: { sets: error.sets.join(',') },
        });
      }
    },
  );

  routes.post(
    '/supportEvalJobs/:evalSet/cancel',
    authenticate,
    authorization,
    evaluate,
    describeRoute({
      tags,
      summary: 'Cancel an evaluation',
      operationId: 'cancelSupportEvalJob',
      description: `Cancels the set's evaluation under way: one still queued, or interrupted, is removed at once; a running one stops before its next model call. A cancelled evaluation is not recorded. Requires \`${AGENT_SETTINGS}\` \`evaluate\`.`,
      responses: {
        '200': dataResponse(z.object({ cancelled: z.literal(true) })),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', z.object({ evalSet: z.enum(EVAL_SET_NAMES) })),
    async (c) => {
      const { evalSet } = c.req.valid('param');
      if (!(await jobs().cancel(evalSet)))
        throw new ApiError({
          status: 'NOT_FOUND',
          reason: 'EVAL_JOB_NOT_FOUND',
          domain: SUPPORT_DOMAIN,
          message: 'This set has no evaluation under way.',
        });
      return c.json({ data: { cancelled: true as const } });
    },
  );

  return routes;
}
