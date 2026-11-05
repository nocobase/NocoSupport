import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import {
  lifecycleDescriptionViewAsync,
  ParameterConfigurationError,
  SYSTEM_ACTOR,
  type JsonObject,
  type LifecycleParameterStore,
  type LifecycleRuntime,
  type ParameterGroup,
} from '@nocobase/lifecycle';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { APPROVAL_LIFECYCLE } from '../../lifecycles/approvals.js';
import { TASK_LIFECYCLE } from '../../lifecycles/tasks.js';
import { ticketLifecycle, TICKET_LIFECYCLE } from '../../lifecycles/tickets.js';
import { LIFECYCLE_PARAMETER_SCOPE } from '../../providers/lifecycles.js';
import { WORKFLOWS_SETTINGS } from '../../support/resources.js';
import { toDate } from '../../support/ticket-rows.js';
import { userNames } from '../../support/tickets.js';
import {
  fieldError,
  ListMeta,
  notFound,
  Page,
  PageSize,
  requireSettings,
  Search,
  str,
  SUPPORT_DOMAIN,
  userIdOf,
  type Condition,
  type SupportEnv,
} from './shared.js';

// Workflow management: the application's lifecycle definitions with their adjustable parameters, and their
// executions — the records each lifecycle runs on, with their transition history. One settings item governs it:
// `read` shows everything here, `update` saves parameters.

const tags = ['Workflow management'];

interface Workflow {
  name: string;
  title: string;
  collection: string;
  groups: readonly ParameterGroup[];
  /** Whether its records carry a `number` that `q` matches, as tickets do. */
  numbered: boolean;
  /** The text field `q` matches and rows show as their title; null for records without one. */
  titleField: string | null;
  /** Who the record is with now: a ticket's or task's owner, an approval's approver. */
  ownerField: string;
}

const WORKFLOWS: readonly Workflow[] = [
  {
    name: TICKET_LIFECYCLE,
    title: 'Tickets',
    collection: 'tickets',
    groups: ticketLifecycle.parameterConfiguration?.groups ?? [],
    numbered: true,
    titleField: 'title',
    ownerField: 'ownerId',
  },
  {
    name: TASK_LIFECYCLE,
    title: 'Tasks',
    collection: 'tasks',
    groups: [],
    numbered: false,
    titleField: 'title',
    ownerField: 'ownerId',
  },
  {
    name: APPROVAL_LIFECYCLE,
    title: 'Approvals',
    collection: 'approvals',
    groups: [],
    numbered: true,
    titleField: null,
    ownerField: 'approverId',
  },
];

const WorkflowParams = z.object({ workflowName: z.string().min(1).max(64) });
const GroupParams = WorkflowParams.extend({
  groupKey: z.string().min(1).max(128),
});
const ExecutionParams = WorkflowParams.extend({
  recordId: z.string().min(1).max(64),
});

const WorkflowSummary = z
  .object({
    name: z.string(),
    title: z.string(),
    stateCount: z.number().int(),
    transitionCount: z.number().int(),
    executionCount: z.number().int(),
    lastActivityAt: z.iso.datetime().nullable(),
  })
  .meta({ ref: 'SupportWorkflowSummary' });

const ParameterGroupView = z
  .object({
    key: z.string(),
    title: z.string(),
    schemaVersion: z.number().int(),
    // The declared fields without their parse functions: type, title, bounds, read mode and bindings.
    fields: z.record(z.string(), z.record(z.string(), z.unknown())),
    revision: z.number().int().meta({
      description:
        'Send it back as `revision`; 0 while the code defaults apply.',
    }),
    values: z.record(z.string(), z.unknown()),
    origin: z.enum(['default', 'configuration']),
    updatedAt: z.iso.datetime().nullable(),
    updatedBy: z.string().nullable(),
  })
  .meta({ ref: 'SupportWorkflowParameterGroup' });

const WorkflowDetail = z
  .object({
    name: z.string(),
    title: z.string(),
    description: z.record(z.string(), z.unknown()).meta({
      description:
        'The lifecycle description view: `description`, `parameters`, `diagram`.',
    }),
    parameterGroups: ParameterGroupView.array(),
    substatuses: z
      .object({
        status: z.string(),
        key: z.string(),
        name: z.string().nullable(),
        isDefault: z.boolean(),
      })
      .array()
      .optional()
      .meta({
        description:
          'The tickets workflow only: the enabled sub-statuses in their order, to draw in each state.',
      }),
    can: z.object({ update: z.boolean() }),
  })
  .meta({ ref: 'SupportWorkflowDetail' });

const SaveParametersInput = z.strictObject({
  revision: z.number().int().min(0),
  requestId: z.string().min(1).max(255),
  // The whole group, field by field; each field's declaration parses and checks its value.
  values: z.record(z.string(), z.unknown()),
});

const ExecutionsQuery = z.object({
  q: Search,
  status: z.string().max(64).optional(),
  page: Page,
  pageSize: PageSize,
  sort: z.enum(['statusChangedAt', 'status']).default('statusChangedAt').meta({
    description:
      '`status` orders by the stored state code, the latest transition first within a state.',
  }),
  order: z.enum(['asc', 'desc']).default('desc'),
});

const Execution = z
  .object({
    recordId: z.string(),
    number: z.number().int().nullable().meta({
      description:
        'The ticket number; null for a record without one, such as a task.',
    }),
    title: z.string(),
    state: z.string(),
    ownerId: z.string().nullable().meta({
      description: 'Who owns the record now; null when nobody does.',
    }),
    owner: z.object({ id: z.string(), name: z.string() }).nullable(),
    substatusId: z.string().nullable().meta({
      description: 'A ticket’s sub-status; null for a record without one.',
    }),
    statusChangedAt: z.iso.datetime(),
    createdAt: z.iso.datetime(),
  })
  .meta({ ref: 'SupportWorkflowExecution' });

const ExecutionDetail = z
  .object({
    record: Execution.extend({ version: z.number().int() }),
    history: z.object({
      transitions: z.array(
        z
          .object({
            actorId: z.string(),
            actorType: z.enum(['person', 'system']).meta({
              description:
                '`system` for the lifecycle itself (the sweep, a continuation): show it as the system.',
            }),
            actor: z
              .object({ id: z.string(), name: z.string() })
              .nullable()
              .meta({
                description:
                  'The person who fired it; null for the system or a user who no longer exists.',
              }),
          })
          .catchall(z.unknown()),
      ),
      effectRuns: z.array(z.record(z.string(), z.unknown())),
    }),
    parameterUsage: z.array(z.record(z.string(), z.unknown())).meta({
      description:
        'The parameter values each transition actually used, as recorded; the current values are on the definition.',
    }),
  })
  .meta({ ref: 'SupportWorkflowExecutionDetail' });

const workflowNotFound = (name: string) =>
  notFound('WORKFLOW_NOT_FOUND', `Workflow ${name} was not found.`);

function workflowOf(name: string): Workflow {
  const workflow = WORKFLOWS.find((item) => item.name === name);
  if (!workflow) throw workflowNotFound(name);
  return workflow;
}

const iso = (value: unknown) => toDate(value)?.toISOString() ?? null;

function executionView(
  workflow: Workflow,
  row: Record<string, unknown>,
  owners: Map<string, { id: string; name: string }>,
) {
  const owner = row[workflow.ownerField];
  const ownerId = owner === null || owner === undefined ? null : str(owner);
  return {
    ownerId,
    owner: ownerId ? (owners.get(ownerId) ?? null) : null,
    recordId: str(row.id),
    number:
      row.number === null || row.number === undefined
        ? null
        : Number(row.number),
    title: workflow.titleField ? str(row[workflow.titleField]) : '',
    state: str(row.status),
    substatusId:
      row.substatusId === null || row.substatusId === undefined
        ? null
        : str(row.substatusId),
    statusChangedAt: iso(row.statusChangedAt) ?? '',
    createdAt: iso(row.createdAt) ?? '',
  };
}

export function workflowRoutes(
  database: DatabaseManager,
  runtime: () => LifecycleRuntime,
  parameters: () => LifecycleParameterStore,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const read = requireSettings(WORKFLOWS_SETTINGS, 'read');
  const update = requireSettings(WORKFLOWS_SETTINGS, 'update');
  const description = (action: 'read' | 'update') =>
    `Requires the \`${WORKFLOWS_SETTINGS}\` settings item's \`${action}\`.`;

  const groupView = async (workflow: Workflow, group: ParameterGroup) => {
    const stored = await parameters().read(
      LIFECYCLE_PARAMETER_SCOPE,
      group.key,
    );
    const defaults = runtime().parameters(workflow.name) as Record<
      string,
      unknown
    >;
    const fields = Object.fromEntries(
      Object.entries(group.fields).map(([key, { parse: _parse, ...field }]) => [
        key,
        { ...field },
      ]),
    );
    return {
      key: group.key,
      title: group.title,
      schemaVersion: group.schemaVersion,
      fields,
      revision: stored?.revision ?? 0,
      values: stored
        ? (stored.values as Record<string, unknown>)
        : Object.fromEntries(
            Object.keys(group.fields).map((key) => [key, defaults[key]]),
          ),
      origin: stored ? ('configuration' as const) : ('default' as const),
      updatedAt: stored ? iso(stored.at) : null,
      updatedBy: stored ? stored.actorId : null,
    };
  };

  routes.get(
    '/workflows',
    authenticate,
    authorization,
    read,
    describeRoute({
      tags,
      summary: 'List workflow definitions',
      operationId: 'listWorkflows',
      description: `${description('read')} Every lifecycle the application runs, with how many records it has and when one last moved.`,
      responses: { '200': listResponse(WorkflowSummary), ...apiErrorResponses },
    }),
    async (c) => {
      const data = [];
      for (const workflow of WORKFLOWS) {
        const described = runtime().describe(workflow.name);
        const [executionCount, last] = await Promise.all([
          database.repository(workflow.collection).count(),
          database
            .connection()
            .query.selectFrom('lifecycleTransitions')
            .select((eb) => [eb.fn.max('at').as('at')])
            .where('lifecycle', '=', workflow.name)
            .executeTakeFirst(),
        ]);
        data.push({
          name: workflow.name,
          title: workflow.title,
          stateCount: described.states.length,
          transitionCount: described.transitions.length,
          executionCount,
          lastActivityAt: iso(last?.at),
        });
      }
      return c.json({ data, meta: { total: data.length } });
    },
  );

  routes.get(
    '/workflows/:workflowName',
    authenticate,
    authorization,
    read,
    describeRoute({
      tags,
      summary: 'Get a workflow definition',
      operationId: 'getWorkflow',
      description: `${description('read')} The definition to draw, and its parameter groups with their current values and revisions. Parameters are read live: a saved value applies to every later transition, records already done included.`,
      responses: {
        '200': dataResponse(WorkflowDetail),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'No such workflow (`WORKFLOW_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', WorkflowParams),
    async (c) => {
      const workflow = workflowOf(c.req.valid('param').workflowName);
      const [view, groups, substatuses, canUpdate] = await Promise.all([
        lifecycleDescriptionViewAsync(runtime(), workflow.name, {
          record: null,
          transactionHandle: undefined,
        }),
        Promise.all(workflow.groups.map((group) => groupView(workflow, group))),
        // A settings dictionary, not lifecycle states, so the description above does not have them. Read here because
        // whoever may read the workflow need not be able to read the sub-status settings.
        workflow.name === TICKET_LIFECYCLE
          ? database
              .connection()
              .query.selectFrom('ticketSubstatuses')
              .select(['status', 'key', 'name', 'isDefault'])
              .where('enabled', '=', true)
              .orderBy('sort', 'asc')
              .orderBy('id', 'asc')
              .execute()
          : undefined,
        c.get('authz').can({
          resource: { type: 'settings', id: WORKFLOWS_SETTINGS },
          action: 'update',
        }),
      ]);
      return c.json({
        data: {
          name: workflow.name,
          title: workflow.title,
          description: view as unknown as Record<string, unknown>,
          parameterGroups: groups,
          ...(substatuses
            ? {
                substatuses: substatuses.map((row) => ({
                  status: String(row.status),
                  key: String(row.key),
                  name:
                    typeof row.name === 'string' && row.name ? row.name : null,
                  isDefault: Boolean(row.isDefault),
                })),
              }
            : {}),
          can: { update: canUpdate },
        },
      });
    },
  );

  routes.put(
    '/workflows/:workflowName/parameters/:groupKey',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Save a workflow parameter group',
      operationId: 'saveWorkflowParameters',
      description: `${description('update')} Saves the whole group against the \`revision\` that was read. The same \`requestId\` with the same values answers the version it saved.`,
      responses: {
        '200': dataResponse(ParameterGroupView, 'The group as saved.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A value is invalid (`CONFIGURATION_INVALID`), or the request id was used with other values (`CONFIGURATION_REQUEST_REUSED`).',
        ),
        '404': apiErrorResponse(
          404,
          'No such workflow or group (`WORKFLOW_NOT_FOUND`, `PARAMETER_GROUP_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Someone saved the group since it was read (`CONFIGURATION_CONFLICT`); `metadata.current` is the group now.',
        ),
      },
    }),
    apiValidator('param', GroupParams),
    apiValidator('json', SaveParametersInput),
    async (c) => {
      const { workflowName, groupKey } = c.req.valid('param');
      const input = c.req.valid('json');
      const workflow = workflowOf(workflowName);
      const group = workflow.groups.find((item) => item.key === groupKey);
      if (!group)
        throw notFound(
          'PARAMETER_GROUP_NOT_FOUND',
          `Parameter group ${groupKey} was not found.`,
        );
      try {
        await database.transaction((connection) =>
          parameters().save(
            {
              scope: LIFECYCLE_PARAMETER_SCOPE,
              group,
              values: input.values as JsonObject,
              expectedRevision: input.revision,
              requestId: input.requestId,
              actorId: userIdOf(c),
              at: new Date().toISOString(),
            },
            connection,
          ),
        );
      } catch (error) {
        if (!(error instanceof ParameterConfigurationError)) throw error;
        if (error.code === 'CONFIGURATION_CONFLICT')
          throw new ApiError({
            status: 'ABORTED',
            reason: 'CONFIGURATION_CONFLICT',
            domain: SUPPORT_DOMAIN,
            message:
              'The parameters were saved by someone else since they were read.',
            metadata: { current: await groupView(workflow, group) },
          });
        if (error.code === 'CONFIGURATION_INVALID')
          throw fieldError('values', 'CONFIGURATION_INVALID', error.message);
        if (error.code === 'CONFIGURATION_REQUEST_REUSED')
          throw fieldError(
            'requestId',
            'CONFIGURATION_REQUEST_REUSED',
            error.message,
          );
        throw error;
      }
      return c.json({ data: await groupView(workflow, group) });
    },
  );

  routes.get(
    '/workflows/:workflowName/executions',
    authenticate,
    authorization,
    read,
    describeRoute({
      tags,
      summary: 'List a workflow’s executions',
      operationId: 'listWorkflowExecutions',
      description: `${description('read')} The records the lifecycle runs on, ordered by their latest transition (\`statusChangedAt\`, then \`recordId\` ascending), most recent first by default, or by \`sort=status\`; \`q\` matches the title, and a ticket’s number (with or without \`#\`), \`status\` the current state.`,
      responses: {
        '200': listResponse(Execution, ListMeta),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'No such workflow (`WORKFLOW_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', WorkflowParams),
    apiValidator('query', ExecutionsQuery),
    async (c) => {
      const workflow = workflowOf(c.req.valid('param').workflowName);
      const { q, status, page, pageSize, sort, order } = c.req.valid('query');
      const number =
        q && workflow.numbered
          ? /^(?:#|NS-|AP-)?(\d{1,9})$/i.exec(q.trim())
          : null;
      const conditions = [
        ...(status
          ? [(f: Parameters<Condition>[0]) => f.string('status').eq(status)]
          : []),
        ...(q
          ? [
              (f: Parameters<Condition>[0]) =>
                f.or([
                  ...(workflow.titleField
                    ? [
                        f
                          .string(workflow.titleField)
                          .includes(q, { mode: 'insensitive' }),
                      ]
                    : []),
                  ...(number ? [f.number('number').eq(Number(number[1]))] : []),
                  // Nothing else to match: a search finds none rather than every record.
                  ...(!workflow.titleField && !number
                    ? [f.string('id').eq('')]
                    : []),
                ]),
            ]
          : []),
      ];
      const filter: Condition | undefined = conditions.length
        ? (f) => f.and(conditions.map((condition) => condition(f)))
        : undefined;
      const repository = database.repository(workflow.collection);
      const [rows, total] = await Promise.all([
        repository.findMany({
          ...(filter ? { filter } : {}),
          // The lifecycle stamps statusChangedAt on every transition, creation and self-transitions included, so it
          // is the time of the record's latest transition.
          sort: (s) =>
            sort === 'status'
              ? [
                  s.field('status')[order](),
                  s.field('statusChangedAt').desc(),
                  s.field('id').asc(),
                ]
              : [s.field('statusChangedAt')[order](), s.field('id').asc()],
          limit: pageSize,
          offset: (page - 1) * pageSize,
        }),
        repository.count(filter ? { filter } : {}),
      ]);
      // Every owner's name in one query.
      const owners = await userNames(
        database.connection(),
        rows.map((row) => row[workflow.ownerField]),
      );
      return c.json({
        data: rows.map((row) => executionView(workflow, row, owners)),
        meta: { page, pageSize, total },
      });
    },
  );

  routes.get(
    '/workflows/:workflowName/executions/:recordId',
    authenticate,
    authorization,
    read,
    describeRoute({
      tags,
      summary: 'Get a workflow execution',
      operationId: 'getWorkflowExecution',
      description: `${description('read')} One record with its transition history — each entry with \`actorType\` (\`person\` or \`system\`) and \`actor\` (\`{ id, name }\`, null for the system) — its effect runs and the parameter values each step used.`,
      responses: {
        '200': dataResponse(ExecutionDetail),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'No such workflow or record (`WORKFLOW_NOT_FOUND`, `EXECUTION_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', ExecutionParams),
    async (c) => {
      const { workflowName, recordId } = c.req.valid('param');
      const workflow = workflowOf(workflowName);
      const row = await database
        .repository(workflow.collection)
        .findOne({ filter: { id: recordId } });
      if (!row)
        throw notFound(
          'EXECUTION_NOT_FOUND',
          `Execution ${recordId} was not found.`,
        );
      const [history, usage] = await Promise.all([
        runtime().history(workflow.name, recordId),
        parameters().listUsage(
          LIFECYCLE_PARAMETER_SCOPE,
          workflow.name,
          recordId,
        ),
      ]);
      // Each transition names who fired it, as the timeline does; the system actor maps to no user.
      const people = await userNames(
        database.connection(),
        history.transitions
          .map((entry) => entry.actorId)
          .filter((id) => id !== SYSTEM_ACTOR.id),
      );
      const transitions = history.transitions.map((entry) => {
        const system = entry.actorId === SYSTEM_ACTOR.id;
        return {
          ...entry,
          actorType: system ? ('system' as const) : ('person' as const),
          actor: system ? null : (people.get(entry.actorId) ?? null),
        };
      });
      return c.json({
        data: {
          record: {
            ...executionView(
              workflow,
              row,
              await userNames(database.connection(), [
                row[workflow.ownerField],
              ]),
            ),
            version: Number(row.lifecycleVersion ?? 0),
          },
          history: {
            transitions,
            effectRuns: history.effectRuns as unknown as Record<
              string,
              unknown
            >[],
          },
          parameterUsage: usage as unknown as Record<string, unknown>[],
        },
      });
    },
  );

  return routes;
}
