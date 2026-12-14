import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import {
  type ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';
import {
  lifecycleDescriptionViewAsync,
  type JsonObject,
  type LifecycleRuntime,
} from '@nocobase/lifecycle';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { WORKFLOWS_SETTINGS } from '../../support/resources.js';
import { availableTransitionsOf, lifecycleApiError } from './ticket-access.js';
import { AvailableTransition } from './ticket-schemas.js';
import {
  notFound,
  requireAction,
  requireSettings,
  userIdOf,
  type SupportCollection,
  type SupportEnv,
} from './shared.js';

// The routes `createLifecycleHook({ basePath: 'lifecycles' })` calls for one lifecycle: its description, one
// record's view, firing a transition, and the operator's actions on an effect run.

export interface RecordLifecycleRoutes {
  /** The lifecycle, also the path segment after `/lifecycles`. */
  lifecycle: string;
  collection: SupportCollection;
  /** The business resource whose `view` reads and whose `handle` fires. */
  resource: string;
  /** `Ticket`, `Task`: names the operations in the API document. */
  noun: string;
  policy(
    authz: AuthorizationContext,
    action: 'view' | 'handle',
  ): Promise<RepositoryPolicy | undefined>;
  notFound(id: string): ApiError;
  handleDenied(): ApiError;
  /** The blocker code each transition carries for a caller who does not handle the record. */
  deniedCode: string;
  /** The business actions the read routes admit ahead of their validators; `view` by default. */
  viewActions?: readonly string[];
  /** Whether the caller may see this record; `view` reaching it by default. */
  canView?: (c: Context<SupportEnv>, id: string) => Promise<boolean>;
  /** Maps a refusal of `fire` to the error the route answers; the standard lifecycle mapping by default. */
  mapError?: (error: unknown) => unknown;
  /** The business actions the fire route admits ahead of its validators; `handle` by default. */
  fireActions?: readonly string[];
  /** Whether the caller may change this record's status at all; `handle` reaching it by default. */
  canFire?: (c: Context<SupportEnv>, id: string) => Promise<boolean>;
  /** Why the record's status cannot change at all now, whoever asks, such as a ticket merged into another. */
  refuseFire?: (id: string) => Promise<ApiError | null>;
  /** Whether the caller may fire this transition, once the request is valid; anything `canFire` admits by default. */
  mayFire?: (
    c: Context<SupportEnv>,
    id: string,
    transition: string,
  ) => Promise<boolean>;
}

const Params = z.object({ recordId: z.string().min(1).max(64) });
const RunParams = Params.extend({ runId: z.string().min(1).max(64) });

const FireInput = z.strictObject({
  transition: z.string().min(1).max(64),
  // A transition's own input, such as `substatusId` and `pausedUntil`; the transition validates it.
  input: z.record(z.string(), z.unknown()).default({}),
  requestId: z.string().min(1).max(255),
  expectVersion: z.number().int().nullable().optional(),
});
const RetryInput = z.strictObject({
  force: z.boolean().optional(),
  reason: z.string().max(1000).optional(),
});

// The record, its log entries and effect runs are the library's shapes.
const RecordView = z
  .object({
    record: z.record(z.string(), z.unknown()),
    state: z.string(),
    version: z.number().int().nullable(),
    available: AvailableTransition.array(),
    history: z.object({
      transitions: z.array(z.record(z.string(), z.unknown())),
      effectRuns: z.array(z.record(z.string(), z.unknown())),
    }),
    parameterValues: z.record(z.string(), z.unknown()).optional(),
  })
  .meta({ ref: 'SupportLifecycleView' });
const FireView = RecordView.extend({ replayed: z.boolean() });
const DescriptionView = z
  .object({
    description: z.record(z.string(), z.unknown()),
    parameters: z.record(z.string(), z.unknown()),
    diagram: z.string(),
  })
  .meta({ ref: 'SupportLifecycleDescription' });

export function recordLifecycleRoutes(
  config: RecordLifecycleRoutes,
  database: DatabaseManager,
  runtime: () => LifecycleRuntime,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const { lifecycle, collection, resource, noun } = config;
  const lower = noun.toLowerCase();
  const tags = [`${noun} lifecycle`];
  const BASE = `/lifecycles/${lifecycle}`;
  const routes = new Hono<SupportEnv>();
  const viewActions = config.viewActions ?? ['view'];
  const viewing = requireAction(
    viewActions.map((action) => ({ resource, action })),
    [collection],
  );
  const operating = requireSettings(WORKFLOWS_SETTINGS, 'update');
  const notFoundReason = `\`${lower.toUpperCase()}_NOT_FOUND\``;

  const reaches = async (
    c: Context<SupportEnv>,
    action: 'view' | 'handle',
    id: string,
  ) => {
    const policy = await config.policy(c.get('authz'), action);
    return policy
      ? database
          .repository(collection)
          .withPolicy(policy)
          .exists({ filter: { id } })
      : false;
  };
  const handles = (c: Context<SupportEnv>, id: string) =>
    config.canFire ? config.canFire(c, id) : reaches(c, 'handle', id);
  const visible = async (c: Context<SupportEnv>, id: string) => {
    const seen = config.canView
      ? await config.canView(c, id)
      : await reaches(c, 'view', id);
    if (!seen) throw config.notFound(id);
  };

  const recordView = async (c: Context<SupportEnv>, id: string) => {
    const me = userIdOf(c);
    const lifecycles = runtime();
    const [view, canHandle] = await Promise.all([
      lifecycles.view(lifecycle, id, { id: me }),
      handles(c, id),
    ]);
    const available = canHandle
      ? view.available
      : await availableTransitionsOf(
          lifecycles,
          lifecycle,
          id,
          me,
          false,
          config.deniedCode,
        );
    return { ...view, available };
  };

  routes.get(
    `${BASE}/lifecycle`,
    authenticate,
    authorization,
    viewing,
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: `Describe the ${lifecycle} lifecycle`,
      operationId: `describe${noun}Lifecycle`,
      description: `Requires \`${resource}\` \`${viewActions.join('` or `')}\`. States, transitions and current parameters.`,
      responses: { '200': dataResponse(DescriptionView), ...apiErrorResponses },
    }),
    async (c) =>
      c.json({
        data: await lifecycleDescriptionViewAsync(runtime(), lifecycle, {
          record: null,
          transactionHandle: undefined,
        }),
      }),
  );

  routes.get(
    `${BASE}/:recordId`,
    authenticate,
    authorization,
    viewing,
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: `Get a ${lower}’s lifecycle view`,
      operationId: `get${noun}LifecycleView`,
      description: `Requires \`${resource}\` \`${viewActions.join('` or `')}\` and seeing the ${lower}. The status, version, the transitions a person may fire with their blockers (a caller who does not handle the ${lower} gets a \`${config.deniedCode}\` blocker on each), and the history.`,
      responses: {
        '200': dataResponse(RecordView),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          `The ${lower} does not exist (${notFoundReason}).`,
        ),
      },
    }),
    apiValidator('param', Params),
    async (c) => {
      const { recordId } = c.req.valid('param');
      await visible(c, recordId);
      return c.json({ data: await recordView(c, recordId) });
    },
  );

  routes.post(
    `${BASE}/:recordId/fire`,
    authenticate,
    authorization,
    requireAction(
      (config.fireActions ?? ['handle']).map((action) => ({
        resource,
        action,
      })),
      [collection],
    ),
    // Permission on the record the URL names, ahead of the declaration and the validators.
    async (c, next) => {
      const id = c.req.param('recordId') ?? '';
      await visible(c, id);
      if (!(await handles(c, id))) throw config.handleDenied();
      return next();
    },
    describeRoute({
      tags,
      summary: `Change a ${lower}’s status`,
      operationId: `fire${noun}Transition`,
      description: `Requires \`${resource}\` \`${(config.fireActions ?? ['handle']).join('` or `')}\` on this ${lower}. Fires a transition people may fire; \`requestId\` makes a repeated request a replay, \`expectVersion\` refuses a decision made on a stale screen.`,
      responses: {
        '200': dataResponse(FireView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The input is invalid (`INVALID_INPUT`, under `input`), the status does not allow it (`INVALID_STATE`), or a rule blocks it for now (`FAILED_PRECONDITION`).',
        ),
        '404': apiErrorResponse(
          404,
          `The ${lower} does not exist (${notFoundReason}).`,
        ),
        '409': apiErrorResponse(
          409,
          `The ${lower} changed since it was read (\`CONFLICT\`).`,
        ),
      },
    }),
    apiValidator('param', Params),
    apiValidator('json', FireInput),
    async (c) => {
      const { recordId } = c.req.valid('param');
      const body = c.req.valid('json');
      if (
        config.mayFire &&
        !(await config.mayFire(c, recordId, body.transition))
      )
        throw config.handleDenied();
      const refusal = await config.refuseFire?.(recordId);
      if (refusal) throw refusal;
      try {
        const result = await runtime().fire(
          lifecycle,
          recordId,
          body.transition,
          {
            actor: { id: userIdOf(c) },
            manual: true,
            input: body.input as JsonObject,
            requestId: body.requestId,
            ...(body.expectVersion === undefined
              ? {}
              : { expect: { version: body.expectVersion } }),
          },
        );
        const view = await recordView(c, recordId);
        return c.json({
          data: { ...view, replayed: result.replayed === true },
        });
      } catch (error) {
        throw config.mapError
          ? config.mapError(error)
          : lifecycleApiError(error, 'input');
      }
    },
  );

  const runOf = async (id: string, runId: string) => {
    const runs = await runtime().listEffectRuns({
      lifecycle,
      recordId: id,
    });
    if (!runs.some((run) => run.id === runId))
      throw notFound(
        'EFFECT_RUN_NOT_FOUND',
        `Effect run ${runId} was not found.`,
      );
  };

  const act = async (
    c: Context<SupportEnv>,
    id: string,
    runId: string,
    work: () => Promise<unknown>,
    continuation = false,
  ) => {
    await visible(c, id);
    await runOf(id, runId);
    try {
      await work();
    } catch (error) {
      throw lifecycleApiError(error, undefined, continuation);
    }
    return c.json({ data: await recordView(c, id) });
  };
  const operation = (summary: string, operationId: string) =>
    describeRoute({
      tags,
      summary,
      operationId,
      description: `An operator action: requires the \`${WORKFLOWS_SETTINGS}\` settings item's \`update\`. The ${lifecycle} lifecycle declares no effects yet.`,
      responses: {
        '200': dataResponse(RecordView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The run cannot be acted on in its state.',
        ),
        '404': apiErrorResponse(
          404,
          `The ${lower} or the run does not exist (${notFoundReason}, \`EFFECT_RUN_NOT_FOUND\`).`,
        ),
      },
    });

  routes.post(
    `${BASE}/:recordId/effectRuns/:runId/retry`,
    authenticate,
    authorization,
    operating,
    operation(`Retry a ${lower}’s effect run`, `retry${noun}EffectRun`),
    apiValidator('param', RunParams),
    apiValidator('json', RetryInput),
    async (c) => {
      const { recordId, runId } = c.req.valid('param');
      const options = c.req.valid('json');
      return act(c, recordId, runId, () => runtime().retryRun(runId, options));
    },
  );
  routes.post(
    `${BASE}/:recordId/effectRuns/:runId/continue`,
    authenticate,
    authorization,
    operating,
    operation(`Continue a ${lower}’s effect run`, `continue${noun}EffectRun`),
    apiValidator('param', RunParams),
    async (c) => {
      const { recordId, runId } = c.req.valid('param');
      return act(c, recordId, runId, () => runtime().continueRun(runId), true);
    },
  );
  routes.post(
    `${BASE}/:recordId/effectRuns/:runId/cancel`,
    authenticate,
    authorization,
    operating,
    operation(`Cancel a ${lower}’s effect run`, `cancel${noun}EffectRun`),
    apiValidator('param', RunParams),
    async (c) => {
      const { recordId, runId } = c.req.valid('param');
      return act(c, recordId, runId, () => runtime().cancelRun(runId));
    },
  );

  return routes;
}
