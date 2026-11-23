import { randomUUID } from 'node:crypto';

import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
  executeIdempotentMutation,
  listResponse,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import {
  parameterIdentity,
  type LifecycleParameterStore,
  type ParameterGroup,
} from '@nocobase/lifecycle';
import { AuthorizationDeniedError } from '@nocobase/authorization/core';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { taskLifecycle, TASK_LIFECYCLE } from '../../lifecycles/tasks.js';
import {
  TICKET_LIFECYCLE,
  TICKET_PARAMETER_DEFAULTS,
  ticketLifecycle,
} from '../../lifecycles/tickets.js';
import { LIFECYCLE_PARAMETER_SCOPE } from '../../providers/lifecycles.js';
import { savedConfiguration } from '../../support/lifecycle-parameters.js';
import {
  ASSIGNMENT_STRATEGIES,
  assignmentRuleOf,
  TICKET_SOURCES,
  type AssignmentRule,
} from '../../support/assignment.js';
import { customerTrustOf } from '../../support/agent-runs.js';
import { ticketParameters } from '../../support/presets.js';
import {
  ASSIGNMENT_RULES_SETTINGS,
  FILES_SETTINGS,
  AGENT_SETTINGS,
  HELP_CENTER_SETTINGS,
  WEB_FORM_SETTINGS,
  WORKFLOWS_SETTINGS,
} from '../../support/resources.js';
import {
  readSetting,
  saveSetting,
  SETTINGS,
  type AgentSettings,
  type WebFormSettings,
  settingHistory,
  type SettingKey,
} from '../../support/settings.js';
import {
  completeAcks,
  legacyAck,
  ownAcks,
} from '../../support/acknowledgements.js';
import { parseJson, toDate } from '../../support/ticket-rows.js';
import { activeUsers, userNames } from '../../support/tickets.js';
import { PRIORITIES, RULE_NAME_MAX } from '../../support/values.js';
import { IdempotencyHeader } from './ticket-schemas.js';
import {
  fieldError,
  iso,
  isVersionConflict,
  notCustomer,
  NameWithin,
  notFound,
  recordChanged,
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  userIdOf,
  Version,
  type SupportEnv,
} from './shared.js';

// The preset workflows' administration: the auto-assignment rules (settings item `support.assignmentRules`), the
// support settings records (`reminders` and `assignment`), the overview of every preset, and the history of each
// lifecycle parameter group. The lifecycle groups themselves are saved through `PUT /workflows/:name/parameters/:key`.

type Row = Record<string, unknown>;

const Id = z.string().min(1).max(64);
const Named = z.object({ id: z.string(), name: z.string() });
const HHMM = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM.');
const unique = <T extends z.ZodType>(item: T, max: number) =>
  z
    .array(item)
    .max(max)
    .refine((values) => new Set(values).size === values.length, {
      message: 'List each value once.',
    });

const TimeWindow = z
  .strictObject({
    weekdays: unique(z.number().int().min(1).max(7), 7).min(1),
    from: HHMM,
    to: HHMM,
    timezone: z.string().min(1).max(64),
  })
  .refine((window) => window.from !== window.to, {
    message: 'The window needs a different start and end.',
    path: ['to'],
  })
  .refine(
    (window) => {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: window.timezone });
        return true;
      } catch {
        return false;
      }
    },
    { message: 'Unknown time zone.', path: ['timezone'] },
  )
  .meta({
    description:
      'ISO weekdays (1 Monday … 7 Sunday) and `HH:MM` in the time zone; `to` before `from` crosses midnight, the hours after it belonging to the weekday the window started on.',
  });

const RuleFields = {
  name: NameWithin(RULE_NAME_MAX),
  serviceIds: unique(Id, 50).meta({ description: 'Empty: any service.' }),
  tagIds: unique(Id, 50).meta({ description: 'Any of them; empty: any.' }),
  sources: unique(z.enum(TICKET_SOURCES), 2),
  priorities: unique(z.enum(PRIORITIES), 4),
  timeWindow: TimeWindow.nullable(),
  strategy: z.enum(ASSIGNMENT_STRATEGIES).meta({
    description:
      '`fixed`: the one person; `roundRobin`: the next in turn; `leastLoad`: the fewest pending and paused tickets.',
  }),
  assigneeIds: unique(Id, 20).min(1),
  enabled: z.boolean(),
};

const CreateRuleInput = z.strictObject({
  ...RuleFields,
  serviceIds: RuleFields.serviceIds.default([]),
  tagIds: RuleFields.tagIds.default([]),
  sources: RuleFields.sources.default([]),
  priorities: RuleFields.priorities.default([]),
  timeWindow: RuleFields.timeWindow.default(null),
  enabled: RuleFields.enabled.default(true),
});
const UpdateRuleInput = z.strictObject({
  version: Version,
  name: RuleFields.name.optional(),
  serviceIds: RuleFields.serviceIds.optional(),
  tagIds: RuleFields.tagIds.optional(),
  sources: RuleFields.sources.optional(),
  priorities: RuleFields.priorities.optional(),
  timeWindow: RuleFields.timeWindow.optional(),
  strategy: RuleFields.strategy.optional(),
  assigneeIds: RuleFields.assigneeIds.optional(),
  enabled: RuleFields.enabled.optional(),
});
const ReorderInput = z.strictObject({
  order: z
    .array(z.strictObject({ id: Id, version: Version }))
    .min(1)
    .max(1000),
});
const RuleParams = z.object({ ruleId: Id });

const RuleView = z
  .object({
    id: z.string(),
    name: z.string(),
    number: z
      .number()
      .int()
      .meta({ description: 'Its place in the matching order, from 1.' }),
    sort: z.number().int(),
    enabled: z.boolean(),
    serviceIds: z.array(z.string()),
    services: z.array(Named),
    tagIds: z.array(z.string()),
    tags: z.array(Named),
    sources: z.array(z.enum(TICKET_SOURCES)),
    priorities: z.array(z.enum(PRIORITIES)),
    timeWindow: z
      .object({
        weekdays: z.array(z.number().int()),
        from: z.string(),
        to: z.string(),
        timezone: z.string(),
      })
      .nullable(),
    strategy: z.enum(ASSIGNMENT_STRATEGIES),
    assignees: z
      .array(
        z.object({
          id: z.string(),
          name: z.string().nullable(),
          enabled: z.boolean().meta({
            description:
              'False for someone disabled, gone or not a colleague: skipped when choosing.',
          }),
        }),
      )
      .meta({ description: 'In the rule’s order.' }),
    updatedAt: z.iso.datetime(),
    version: z.number().int(),
  })
  .meta({ ref: 'SupportAssignmentRule' });
type RuleView = z.infer<typeof RuleView>;

const CandidatesQuery = z.object({
  q: z.string().trim().max(255).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50),
});

const ReminderValues = SETTINGS.reminders.schema;
const AssignmentValues = SETTINGS.assignment.schema;
const PortalImpactValues = SETTINGS.portalImpact.schema;
const PortalValues = SETTINGS.portal.schema;
const AgentValues = SETTINGS.agent.schema;
const HelpCenterValues = SETTINGS.helpCenter.schema;
const WebFormValues = SETTINGS.webForm.schema;
const UploadValues = SETTINGS.uploads.schema;
const settingView = (values: z.ZodType) =>
  z.object({
    key: z.string(),
    values,
    version: z
      .number()
      .int()
      .meta({ description: '0 until first saved; send it back to PUT.' }),
    updatedAt: z.iso.datetime().nullable(),
    updatedBy: Named.nullable(),
  });
const SettingChange = z
  .object({
    version: z.number().int(),
    values: z.record(z.string(), z.unknown()),
    previous: z.record(z.string(), z.unknown()).nullable(),
    actor: Named.nullable(),
    at: z.iso.datetime(),
  })
  .meta({ ref: 'SupportSettingChange' });

const SettingParams = z.object({
  key: z.enum([
    'reminders',
    'assignment',
    'portalImpact',
    'portal',
    'agent',
    'helpCenter',
    'webForm',
    'uploads',
  ]),
});
const SaveSettingInput = z.strictObject({
  version: z.number().int().min(0),
  values: z.record(z.string(), z.unknown()),
});

const Preset = z
  .object({
    key: z.enum([
      'autoAssignment',
      'waitingCustomer',
      'reopening',
      'serviceExpiring',
      'taskDueSoon',
      'portalImpact',
    ]),
    enabled: z
      .boolean()
      .nullable()
      .meta({ description: 'Null for a preset without a switch.' }),
    summary: z.record(z.string(), z.unknown()),
    source: z.discriminatedUnion('kind', [
      z.object({
        kind: z.literal('lifecycleGroup'),
        workflow: z.string(),
        group: z.string(),
        revision: z.number().int(),
        values: z.record(z.string(), z.unknown()),
      }),
      z.object({
        kind: z.literal('setting'),
        key: z.enum(['reminders', 'assignment', 'portalImpact']),
        version: z.number().int(),
        values: z.record(z.string(), z.unknown()),
      }),
    ]),
    can: z.object({ update: z.boolean() }),
  })
  .meta({ ref: 'SupportWorkflowPreset' });

const GroupParams = z.object({
  workflowName: z.string().min(1).max(64),
  groupKey: z.string().min(1).max(128),
});
const GroupVersion = z
  .object({
    revision: z.number().int(),
    values: z.record(z.string(), z.unknown()),
    actor: Named.nullable(),
    actorId: z.string(),
    at: z.iso.datetime(),
  })
  .meta({ ref: 'SupportWorkflowParameterVersion' });

const GROUPS: Readonly<Record<string, readonly ParameterGroup[]>> = {
  [TICKET_LIFECYCLE]: ticketLifecycle.parameterConfiguration?.groups ?? [],
  [TASK_LIFECYCLE]: taskLifecycle.parameterConfiguration?.groups ?? [],
};

const ruleNotFound = (id: string) =>
  notFound('ASSIGNMENT_RULE_NOT_FOUND', `Assignment rule ${id} was not found.`);
const nameTaken = () =>
  new ApiError({
    status: 'ALREADY_EXISTS',
    reason: 'RULE_NAME_TAKEN',
    domain: SUPPORT_DOMAIN,
    message: 'Another assignment rule has this name.',
    fieldViolations: [
      {
        field: 'name',
        reason: 'RULE_NAME_TAKEN',
        description: 'Another assignment rule has this name.',
      },
    ],
  });

async function ruleViews(
  connection: DatabaseConnection,
  rows: readonly Row[],
  numbers: ReadonlyMap<string, number>,
): Promise<RuleView[]> {
  const rules = rows.map((row) => ({ row, rule: assignmentRuleOf(row) }));
  const all = (pick: (rule: AssignmentRule) => readonly string[] | null) => [
    ...new Set(rules.flatMap(({ rule }) => pick(rule) ?? [])),
  ];
  const [services, tags, people, active] = await Promise.all([
    namesOf(
      connection,
      'services',
      all((rule) => rule.serviceIds),
    ),
    namesOf(
      connection,
      'tags',
      all((rule) => rule.tagIds),
    ),
    userNames(
      connection,
      all((rule) => rule.assigneeIds),
    ),
    activeUsers(
      connection,
      all((rule) => rule.assigneeIds),
    ),
  ]);
  return rules.map(({ row, rule }) => ({
    id: rule.id,
    name: rule.name,
    number: numbers.get(rule.id) ?? 0,
    sort: rule.sort,
    enabled: rule.enabled,
    serviceIds: [...(rule.serviceIds ?? [])],
    services: (rule.serviceIds ?? []).flatMap((id) =>
      services.has(id) ? [{ id, name: services.get(id)! }] : [],
    ),
    tagIds: [...(rule.tagIds ?? [])],
    tags: (rule.tagIds ?? []).flatMap((id) =>
      tags.has(id) ? [{ id, name: tags.get(id)! }] : [],
    ),
    sources: [...(rule.sources ?? [])] as RuleView['sources'],
    priorities: [...(rule.priorities ?? [])] as RuleView['priorities'],
    timeWindow:
      rule.weekdays?.length && rule.timeFrom && rule.timeTo
        ? {
            weekdays: [...rule.weekdays],
            from: rule.timeFrom,
            to: rule.timeTo,
            timezone: rule.timezone ?? 'UTC',
          }
        : null,
    strategy: rule.strategy,
    assignees: rule.assigneeIds.map((id) => ({
      id,
      name: people.get(id)?.name ?? null,
      enabled: active.has(id),
    })),
    updatedAt: iso(row.updatedAt),
    version: Number(row.version),
  }));
}

async function namesOf(
  connection: DatabaseConnection,
  table: 'services' | 'tags',
  ids: readonly string[],
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows = await connection.query
    .selectFrom(table)
    .select(['id', 'name'])
    .where('id', 'in', [...ids])
    .execute();
  return new Map(rows.map((row) => [str(row.id), str(row.name)]));
}

/** Every rule in matching order, with its place. */
async function orderedRules(connection: DatabaseConnection): Promise<Row[]> {
  return connection.repository('assignmentRules').findMany({
    sort: (s) => [s.field('sort').asc(), s.field('id').asc()],
    limit: 1000,
  });
}

const numbersOf = (rows: readonly Row[]) =>
  new Map(rows.map((row, index) => [str(row.id), index + 1]));

/** The references a rule names exist; the people added are enabled colleagues, never customers. */
async function checkRule(
  connection: DatabaseConnection,
  input: {
    name?: string;
    serviceIds?: readonly string[];
    tagIds?: readonly string[];
    strategy?: string;
    assigneeIds?: readonly string[];
  },
  current: AssignmentRule | null,
): Promise<void> {
  if (input.name !== undefined) {
    const wanted = input.name.toLocaleLowerCase();
    const others = await connection.query
      .selectFrom('assignmentRules')
      .select(['id', 'name'])
      .execute();
    if (
      others.some(
        (row) =>
          str(row.id) !== current?.id &&
          str(row.name).toLocaleLowerCase() === wanted,
      )
    )
      throw nameTaken();
  }
  for (const [field, table, ids] of [
    ['serviceIds', 'services', input.serviceIds],
    ['tagIds', 'tags', input.tagIds],
  ] as const) {
    if (!ids?.length) continue;
    const found = await namesOf(connection, table, ids);
    const missing = ids.find((id) => !found.has(id));
    if (missing)
      throw fieldError(
        field,
        field === 'serviceIds' ? 'SERVICE_INVALID' : 'TAG_INVALID',
        `${missing} does not exist.`,
      );
  }
  const strategy = input.strategy ?? current?.strategy;
  const assignees = input.assigneeIds ?? current?.assigneeIds ?? [];
  if (strategy === 'fixed' && assignees.length !== 1)
    throw fieldError(
      'assigneeIds',
      'ASSIGNEES_INVALID',
      'A fixed rule names exactly one person.',
    );
  if (input.assigneeIds) {
    // Someone already on the rule may stay after being disabled (skipped when choosing); someone added may not.
    const added = input.assigneeIds.filter(
      (id) => !current?.assigneeIds.includes(id),
    );
    const active = await activeUsers(connection, added);
    const invalid = added.find((id) => !active.has(id));
    if (invalid)
      throw fieldError(
        'assigneeIds',
        'ASSIGNEE_INVALID',
        `User ${invalid} is not an enabled colleague.`,
      );
  }
}

const ruleValues = (input: Partial<z.infer<typeof CreateRuleInput>>) => {
  const values: Record<string, unknown> = {};
  for (const key of ['name', 'strategy', 'enabled'] as const)
    if (input[key] !== undefined) values[key] = input[key];
  for (const key of [
    'serviceIds',
    'tagIds',
    'sources',
    'priorities',
    'assigneeIds',
  ] as const)
    if (input[key] !== undefined) values[key] = JSON.stringify(input[key]);
  if (input.timeWindow !== undefined)
    Object.assign(values, {
      weekdays: input.timeWindow
        ? JSON.stringify(input.timeWindow.weekdays)
        : null,
      timeFrom: input.timeWindow?.from ?? null,
      timeTo: input.timeWindow?.to ?? null,
      timezone: input.timeWindow?.timezone ?? null,
    });
  return values;
};

export function presetRoutes(
  database: DatabaseManager,
  parameters: () => LifecycleParameterStore,
  appName: string,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();
  const rulesRead = requireSettings(ASSIGNMENT_RULES_SETTINGS, 'read');
  const rulesUpdate = requireSettings(ASSIGNMENT_RULES_SETTINGS, 'update');
  const workflowsRead = requireSettings(WORKFLOWS_SETTINGS, 'read');
  const ruleTags = ['Assignment rules'];
  const ruleDescription = (action: 'read' | 'update') =>
    `Requires the \`${ASSIGNMENT_RULES_SETTINGS}\` settings item's \`${action}\`.`;

  const readRule = async (id: string) => {
    const rows = await orderedRules(root());
    const row = rows.find((item) => str(item.id) === id);
    return row
      ? (await ruleViews(root(), [row], numbersOf(rows)))[0]
      : undefined;
  };

  routes.get(
    '/assignmentRules',
    authenticate,
    authorization,
    rulesRead,
    describeRoute({
      tags: ruleTags,
      summary: 'List the auto-assignment rules',
      operationId: 'listAssignmentRules',
      description: `${ruleDescription('read')} In matching order: a ticket created without an owner goes to the people of the first enabled rule whose conditions all hold; ineligible people are skipped, and when nobody is left the ticket stays unassigned.`,
      responses: { '200': listResponse(RuleView), ...apiErrorResponses },
    }),
    async (c) => {
      const rows = await orderedRules(root());
      return c.json({
        data: await ruleViews(root(), rows, numbersOf(rows)),
        meta: { total: rows.length },
      });
    },
  );

  routes.post(
    '/assignmentRules',
    authenticate,
    authorization,
    rulesUpdate,
    describeRoute({
      tags: ruleTags,
      summary: 'Create an auto-assignment rule',
      operationId: 'createAssignmentRule',
      description: `${ruleDescription('update')} The rule goes last. Send an \`Idempotency-Key\`.`,
      responses: {
        '201': dataResponse(RuleView, 'The rule.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid (`SERVICE_INVALID`, `TAG_INVALID`, `ASSIGNEE_INVALID`, `ASSIGNEES_INVALID`), or the operation key is.',
        ),
        '409': apiErrorResponse(
          409,
          'Another rule has this name (`RULE_NAME_TAKEN`), or the operation key was used for another request (`OPERATION_CONFLICT`).',
        ),
      },
    }),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateRuleInput),
    async (c) => {
      const input = c.req.valid('json');
      const key = c.req.valid('header')['idempotency-key'];
      const me = userIdOf(c);
      const result = await executeIdempotentMutation({
        connection: root(),
        key,
        principal: `${appName}:${me}`,
        operation: 'assignmentRules/create',
        input,
        authorize: () => undefined,
        authorizeReplay: async () => undefined,
        execute: async (connection) => {
          await checkRule(connection, input, null);
          const last = await connection.query
            .selectFrom('assignmentRules')
            .select((eb) => [eb.fn.max<number>('sort').as('sort')])
            .executeTakeFirst();
          const sort =
            last?.sort === null || last?.sort === undefined
              ? 10
              : Number(last.sort) + 10;
          const id = randomUUID();
          const now = new Date();
          await connection.query
            .insertInto('assignmentRules')
            .values({
              id,
              sort,
              ...ruleValues(input),
              createdAt: now,
              updatedAt: now,
              version: 1,
            })
            .execute();
          return { id };
        },
      });
      c.header('Idempotency-Replayed', String(result.replayed));
      const rule = await readRule(result.data.id);
      if (!rule) throw ruleNotFound(result.data.id);
      return c.json({ data: rule }, 201);
    },
  );

  routes.patch(
    '/assignmentRules/:ruleId',
    authenticate,
    authorization,
    rulesUpdate,
    describeRoute({
      tags: ruleTags,
      summary: 'Change an auto-assignment rule',
      operationId: 'updateAssignmentRule',
      description: `${ruleDescription('update')} Send the fields that change with the \`version\` that was read. Applies to tickets created from now on.`,
      responses: {
        '200': dataResponse(RuleView, 'The rule.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The rule does not exist (`ASSIGNMENT_RULE_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Another rule has this name (`RULE_NAME_TAKEN`), or the rule was saved since it was read (`RECORD_CHANGED`, `metadata.record`).',
        ),
      },
    }),
    apiValidator('param', RuleParams),
    apiValidator('json', UpdateRuleInput),
    async (c) => {
      const { ruleId } = c.req.valid('param');
      const { version, ...input } = c.req.valid('json');
      const repository = root().repository('assignmentRules');
      const row = await repository.findOne({ filter: { id: ruleId } });
      if (!row) throw ruleNotFound(ruleId);
      if (Number(row.version) !== version)
        throw recordChanged(await readRule(ruleId));
      await checkRule(root(), input, assignmentRuleOf(row));
      try {
        await repository.updateOne({
          filter: { id: ruleId },
          ifVersion: version,
          values: { ...ruleValues(input), updatedAt: new Date() },
        });
      } catch (error) {
        if (isVersionConflict(error))
          throw recordChanged(await readRule(ruleId));
        throw error;
      }
      return c.json({ data: (await readRule(ruleId))! });
    },
  );

  routes.delete(
    '/assignmentRules/:ruleId',
    authenticate,
    authorization,
    rulesUpdate,
    describeRoute({
      tags: ruleTags,
      summary: 'Delete an auto-assignment rule',
      operationId: 'deleteAssignmentRule',
      description: `${ruleDescription('update')} Tickets it assigned keep their owner, and their timeline keeps its name.`,
      responses: {
        '204': emptyResponse('The rule was deleted.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The rule does not exist (`ASSIGNMENT_RULE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', RuleParams),
    async (c) => {
      const { ruleId } = c.req.valid('param');
      const result = await root()
        .repository('assignmentRules')
        .deleteMany({ filter: { id: ruleId } });
      if (!result.deletedCount) throw ruleNotFound(ruleId);
      return c.body(null, 204);
    },
  );

  routes.post(
    '/assignmentRules/reorder',
    authenticate,
    authorization,
    rulesUpdate,
    describeRoute({
      tags: ruleTags,
      summary: 'Reorder the auto-assignment rules',
      operationId: 'reorderAssignmentRules',
      description: `${ruleDescription('update')} Send every rule in the new matching order with the version that was read; all move or none does.`,
      responses: {
        '200': listResponse(RuleView),
        ...apiErrorResponses,
        '409': apiErrorResponse(
          409,
          'A rule changed, was added or was deleted since the list was read (`RECORD_CHANGED`); nothing moved, and `metadata.record` is the latest list.',
        ),
      },
    }),
    apiValidator('json', ReorderInput),
    async (c) => {
      const { order } = c.req.valid('json');
      const moved = await database
        .transaction(async (connection) => {
          const current = await connection.query
            .selectFrom('assignmentRules')
            .select(['id', 'version'])
            .execute();
          const versions = new Map(
            current.map((row) => [str(row.id), Number(row.version)]),
          );
          const ids = new Set(order.map((entry) => entry.id));
          if (
            ids.size !== order.length ||
            ids.size !== versions.size ||
            order.some((entry) => versions.get(entry.id) !== entry.version)
          )
            return false;
          for (const [index, entry] of order.entries())
            await connection.repository('assignmentRules').updateOne({
              filter: { id: entry.id },
              ifVersion: entry.version,
              values: { sort: (index + 1) * 10, updatedAt: new Date() },
            });
          return true;
        })
        .catch((error: unknown) => {
          if (isVersionConflict(error)) return false;
          throw error;
        });
      const rows = await orderedRules(root());
      const rules = await ruleViews(root(), rows, numbersOf(rows));
      if (!moved) throw recordChanged(rules);
      return c.json({ data: rules, meta: { total: rules.length } });
    },
  );

  routes.get(
    '/assignmentCandidates',
    authenticate,
    authorization,
    rulesRead,
    describeRoute({
      tags: ruleTags,
      summary: 'List the people a rule may name',
      operationId: 'listAssignmentCandidates',
      description: `${ruleDescription('read')} Enabled people by name, never customer (portal) accounts, matching \`q\` by name or email, at most \`limit\` (50 by default).`,
      responses: {
        '200': dataResponse(Named.array()),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', CandidatesQuery),
    async (c) => {
      const { q, limit } = c.req.valid('query');
      let query = database
        .query()
        .selectFrom('user')
        .select(['id', 'name'])
        .where('kind', '=', 'person')
        .where('disabledAt', 'is', null)
        .where('deletedAt', 'is', null)
        .where(notCustomer);
      if (q) {
        const pattern = `%${q}%`;
        query = query.where((eb) =>
          eb.or([eb('name', 'like', pattern), eb('email', 'like', pattern)]),
        );
      }
      const rows = await query.orderBy('name', 'asc').limit(limit).execute();
      return c.json({
        data: rows.map((row) => ({ id: str(row.id), name: str(row.name) })),
      });
    },
  );

  // Support settings records.

  const settingsTags = ['Support settings'];
  /** `reminders`, `portalImpact` and `portal` belong to workflow management, `assignment` to the assignment rules, `uploads` to the files. */
  const settingItem = (key: SettingKey) =>
    key === 'reminders' || key === 'portalImpact' || key === 'portal'
      ? WORKFLOWS_SETTINGS
      : key === 'uploads'
        ? FILES_SETTINGS
        : key === 'webForm'
          ? WEB_FORM_SETTINGS
          : key === 'agent'
            ? AGENT_SETTINGS
            : key === 'helpCenter'
              ? HELP_CENTER_SETTINGS
              : ASSIGNMENT_RULES_SETTINGS;
  /** Admits a caller who may `action` any of the record's settings items. */
  const settingGuard =
    (action: 'read' | 'update'): MiddlewareHandler<SupportEnv> =>
    async (c, next) => {
      const key = c.req.param('key') as SettingKey;
      // Reading `assignment` is also open to workflow management, whose overview shows its switch.
      const items =
        action === 'read' && key === 'assignment'
          ? [ASSIGNMENT_RULES_SETTINGS, WORKFLOWS_SETTINGS]
          : [settingItem(key)];
      const authz = c.get('authz');
      const decisions = await Promise.all(
        items.map((id) =>
          authz.authorize({ resource: { type: 'settings', id }, action }),
        ),
      );
      const allowed = decisions.find((decision) => decision.effect !== 'deny');
      if (allowed) return next();
      throw new AuthorizationDeniedError(decisions[0]);
    };

  const settingRecord = async (key: SettingKey) => {
    const record = await readSetting(root(), key);
    const people = record.updatedById
      ? await userNames(root(), [record.updatedById])
      : new Map<string, { id: string; name: string }>();
    return {
      key,
      // The web form's acknowledgement in every language, the one text it kept before standing for its own.
      values:
        key === 'webForm'
          ? (() => {
              const { ack, ...rest } = record.values as WebFormSettings;
              return {
                ...rest,
                acks: completeAcks('webForm', rest.acks, legacyAck(ack)),
              };
            })()
          : record.values,
      version: record.version,
      updatedAt: record.updatedAt,
      updatedBy: record.updatedById
        ? (people.get(record.updatedById) ?? null)
        : null,
    };
  };

  routes.get(
    '/supportSettings/:key',
    authenticate,
    authorization,
    settingGuard('read'),
    describeRoute({
      tags: settingsTags,
      summary: 'Get a support settings record',
      operationId: 'getSupportSetting',
      description: `\`reminders\` (\`serviceExpiringDays\`, \`taskDueSoonHours\`) requires the \`${WORKFLOWS_SETTINGS}\` settings item's \`read\`; \`assignment\` (\`enabled\`) requires \`${ASSIGNMENT_RULES_SETTINGS}\` or \`${WORKFLOWS_SETTINGS}\` \`read\`; \`portalImpact\` (the priority per impact: \`unsure\`, \`self\`, \`team\`, \`business\`) and \`portal\` (\`enabled\`) require \`${WORKFLOWS_SETTINGS}\` \`read\`; \`uploads\` (\`maxFileSizeMb\`, \`maxFilesPerItem\`, \`blockedExtensions\`) requires \`${FILES_SETTINGS}\` \`read\`. \`webForm\` (\`enabled\`, \`mailboxId\`) requires \`${WEB_FORM_SETTINGS}\` \`read\`. \`agent\` (\`enabled\`, \`model\`) requires \`${AGENT_SETTINGS}\` \`read\`. \`helpCenter\` (\`enabled\`) requires \`${HELP_CENTER_SETTINGS}\` \`read\`. A record never saved answers its defaults with version 0.`,
      responses: {
        '200': dataResponse(
          settingView(
            z.union([
              ReminderValues,
              AssignmentValues,
              PortalImpactValues,
              PortalValues,
              AgentValues,
              HelpCenterValues,
              WebFormValues,
              UploadValues,
            ]),
          ),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', SettingParams),
    async (c) =>
      c.json({ data: await settingRecord(c.req.valid('param').key) }),
  );

  routes.put(
    '/supportSettings/:key',
    authenticate,
    authorization,
    settingGuard('update'),
    describeRoute({
      tags: settingsTags,
      summary: 'Save a support settings record',
      operationId: 'saveSupportSetting',
      description: `Requires \`update\` of the record's settings item (\`reminders\`, \`portalImpact\`, \`portal\`: \`${WORKFLOWS_SETTINGS}\`; \`assignment\`: \`${ASSIGNMENT_RULES_SETTINGS}\`). Send every value with the \`version\` that was read. Applies from the next reminder sweep or the next ticket; reminders already sent stay. \`portal\` applies to the customer's next call: while it is off, the portal answers them \`PORTAL_CLOSED\` and its files are not served.`,
      responses: {
        '200': dataResponse(
          settingView(
            z.union([
              ReminderValues,
              AssignmentValues,
              PortalImpactValues,
              PortalValues,
              AgentValues,
              HelpCenterValues,
              WebFormValues,
              UploadValues,
            ]),
          ),
        ),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A value is invalid (`INVALID_INPUT`, under `values`), the web form is being opened with no enabled mailbox (`WEB_FORM_MAILBOX_REQUIRED`), or the agents are being turned on with no model (`AGENT_MODEL_REQUIRED`), or the customer agent is being let send while its latest decided drafts fall short of `customerTrust` (`AGENT_TRUST_NOT_MET`).',
        ),
        '409': apiErrorResponse(
          409,
          'Saved by someone else since it was read (`RECORD_CHANGED`); `metadata.record` is the latest.',
        ),
      },
    }),
    apiValidator('param', SettingParams),
    apiValidator('json', SaveSettingInput),
    async (c) => {
      const { key } = c.req.valid('param');
      const input = c.req.valid('json');
      const parsed = SETTINGS[key].schema.safeParse(input.values);
      if (!parsed.success)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'A value is invalid.',
          fieldViolations: parsed.error.issues.map((issue) => ({
            field: ['values', ...issue.path.map(String)].join('.'),
            reason: 'INVALID_INPUT',
            description: issue.message,
          })),
        });
      if (key === 'agent') {
        const { enabled, model, customerAgent, customerTrust } =
          parsed.data as AgentSettings;
        if (enabled && !model)
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'AGENT_MODEL_REQUIRED',
            domain: SUPPORT_DOMAIN,
            message: 'Choose a model before turning the agents on.',
          });
        // Sending directly is earned by the figures. Once on, each reply reads them again and drafts while they fall short.
        if (
          customerAgent === 'auto' &&
          (await readSetting(root(), 'agent')).values.customerAgent !==
            'auto' &&
          !(await customerTrustOf(root(), customerTrust)).met
        )
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason: 'AGENT_TRUST_NOT_MET',
            domain: SUPPORT_DOMAIN,
            message:
              'Too few of the customer agent’s recent drafts went out unchanged to let it send.',
          });
      }
      if (key === 'webForm') {
        const { enabled, mailboxId } = parsed.data as WebFormSettings;
        const mailbox =
          enabled && mailboxId
            ? await root()
                .query.selectFrom('supportMailboxes')
                .select('id')
                .where('id', '=', mailboxId)
                .where('enabled', '=', true)
                .executeTakeFirst()
            : undefined;
        if (enabled && !mailbox)
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'WEB_FORM_MAILBOX_REQUIRED',
            domain: SUPPORT_DOMAIN,
            message: 'The web form needs an enabled mailbox to answer from.',
          });
      }
      // The web form keeps the texts a person changed; the one text kept before is then read no more.
      const values =
        key === 'webForm'
          ? {
              ...(parsed.data as WebFormSettings),
              ack: '',
              acks: ownAcks('webForm', (parsed.data as WebFormSettings).acks),
            }
          : parsed.data;
      const outcome = await saveSetting(
        root(),
        key,
        values as never,
        input.version,
        userIdOf(c),
      );
      if (outcome === 'stale') throw recordChanged(await settingRecord(key));
      return c.json({ data: await settingRecord(key) });
    },
  );

  routes.get(
    '/supportSettings/:key/history',
    authenticate,
    authorization,
    settingGuard('read'),
    describeRoute({
      tags: settingsTags,
      summary: 'The saved versions of a support settings record',
      operationId: 'listSupportSettingHistory',
      description:
        'Newest first: who saved what, and what it replaced. Requires what reading the record does.',
      responses: {
        '200': dataResponse(SettingChange.array()),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', SettingParams),
    async (c) => {
      const changes = await settingHistory(root(), c.req.valid('param').key);
      const people = await userNames(
        root(),
        changes.map((change) => change.actorId),
      );
      return c.json({
        data: changes.map(({ actorId, ...change }) => ({
          ...change,
          actor: actorId ? (people.get(actorId) ?? null) : null,
        })),
      });
    },
  );

  // The overview of every preset.

  routes.get(
    '/workflows/presets',
    authenticate,
    authorization,
    workflowsRead,
    describeRoute({
      tags: ['Workflow management'],
      summary: 'The preset workflows',
      operationId: 'listWorkflowPresets',
      description: `Requires the \`${WORKFLOWS_SETTINGS}\` settings item's \`read\`. Each preset with its switch, its current values and where it is saved: a lifecycle group (\`PUT /workflows/{workflow}/parameters/{group}\` with \`revision\`) or a support settings record (\`PUT /supportSettings/{key}\` with \`version\`); \`can.update\` says whether the caller may.`,
      responses: { '200': dataResponse(Preset.array()), ...apiErrorResponses },
    }),
    async (c) => {
      const authz = c.get('authz');
      const may = async (id: string) =>
        (
          await authz.authorize({
            resource: { type: 'settings', id },
            action: 'update',
          })
        ).effect !== 'deny';
      const [
        workflowsUpdate,
        rulesUpdateAllowed,
        reminders,
        assignment,
        portalImpact,
        rules,
      ] = await Promise.all([
        may(WORKFLOWS_SETTINGS),
        may(ASSIGNMENT_RULES_SETTINGS),
        readSetting(root(), 'reminders'),
        readSetting(root(), 'assignment'),
        readSetting(root(), 'portalImpact'),
        root()
          .query.selectFrom('assignmentRules')
          .select(['enabled'])
          .execute(),
      ]);
      const group = async (workflow: string, key: string) => {
        // The workflow's saved revision holds every group of it.
        const stored = await savedConfiguration(parameters(), workflow);
        const fields =
          GROUPS[workflow]?.find((item) => item.key === key)?.fields ?? {};
        const defaults = TICKET_PARAMETER_DEFAULTS as unknown as Record<
          string,
          unknown
        >;
        return {
          kind: 'lifecycleGroup' as const,
          workflow,
          group: key,
          revision: stored?.revision ?? 0,
          values: Object.fromEntries(
            Object.keys(fields).map((field) => [
              field,
              stored && Object.hasOwn(stored.values, field)
                ? stored.values[field]
                : defaults[field],
            ]),
          ),
        };
      };
      const ticket = await ticketParameters();
      const [waiting, reopening] = await Promise.all([
        group(TICKET_LIFECYCLE, 'waitingCustomer'),
        group(TICKET_LIFECYCLE, 'reopening'),
      ]);
      const reminderSource = {
        kind: 'setting' as const,
        key: 'reminders' as const,
        version: reminders.version,
        values: reminders.values,
      };
      return c.json({
        data: [
          {
            key: 'autoAssignment',
            enabled: assignment.values.enabled,
            summary: {
              ruleCount: rules.length,
              enabledRuleCount: rules.filter((row) => Boolean(row.enabled))
                .length,
            },
            source: {
              kind: 'setting',
              key: 'assignment',
              version: assignment.version,
              values: assignment.values,
            },
            can: { update: rulesUpdateAllowed },
          },
          {
            key: 'waitingCustomer',
            enabled: ticket.waitingCustomerEnabled,
            summary: {
              remindAfterDays: ticket.remindAfterDays,
              closeAfterDays: ticket.closeAfterDays,
            },
            source: waiting,
            can: { update: workflowsUpdate },
          },
          {
            key: 'reopening',
            enabled: null,
            summary: { reopenWithinDays: ticket.reopenWithinDays },
            source: reopening,
            can: { update: workflowsUpdate },
          },
          {
            key: 'serviceExpiring',
            enabled: null,
            summary: {
              serviceExpiringDays: reminders.values.serviceExpiringDays,
            },
            source: reminderSource,
            can: { update: workflowsUpdate },
          },
          {
            key: 'taskDueSoon',
            enabled: null,
            summary: { taskDueSoonHours: reminders.values.taskDueSoonHours },
            source: reminderSource,
            can: { update: workflowsUpdate },
          },
          {
            key: 'portalImpact',
            enabled: null,
            summary: {},
            source: {
              kind: 'setting',
              key: 'portalImpact',
              version: portalImpact.version,
              values: portalImpact.values,
            },
            can: { update: workflowsUpdate },
          },
        ],
      });
    },
  );

  routes.get(
    '/workflows/:workflowName/parameters/:groupKey/history',
    authenticate,
    authorization,
    workflowsRead,
    describeRoute({
      tags: ['Workflow management'],
      summary: 'The saved versions of a workflow parameter group',
      operationId: 'listWorkflowParameterHistory',
      description: `Requires the \`${WORKFLOWS_SETTINGS}\` settings item's \`read\`. Every saved version, newest first: who saved which values when. Empty while the code defaults apply.`,
      responses: {
        '200': dataResponse(GroupVersion.array()),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'No such workflow or group (`PARAMETER_GROUP_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', GroupParams),
    async (c) => {
      const { workflowName, groupKey } = c.req.valid('param');
      if (!GROUPS[workflowName]?.some((item) => item.key === groupKey))
        throw notFound(
          'PARAMETER_GROUP_NOT_FOUND',
          `Parameter group ${groupKey} was not found.`,
        );
      // The workflow's revisions, each holding every group: the group's own fields of each are answered.
      const head = await savedConfiguration(parameters(), workflowName);
      if (!head) return c.json({ data: [] });
      const own = Object.keys(
        GROUPS[workflowName]?.find((item) => item.key === groupKey)?.fields ??
          {},
      );
      const ids = Array.from({ length: head.revision }, (_, index) =>
        parameterIdentity(
          LIFECYCLE_PARAMETER_SCOPE,
          workflowName,
          head.revision - index,
        ),
      );
      const rows = await root()
        .query.selectFrom('lifecycleParameterVersions')
        .select(['id', 'payload'])
        .where('id', 'in', ids)
        .execute();
      const versions = rows
        .map((row) => parseJson<Record<string, unknown>>(row.payload) ?? {})
        .sort((a, b) => Number(b.revision) - Number(a.revision));
      const people = await userNames(
        root(),
        versions.map((version) => version.actorId),
      );
      return c.json({
        data: versions.map((version) => ({
          revision: Number(version.revision),
          values: Object.fromEntries(
            Object.entries(
              (version.values as Record<string, unknown>) ?? {},
            ).filter(([field]) => own.includes(field)),
          ),
          actorId: str(version.actorId),
          actor: people.get(str(version.actorId)) ?? null,
          at: toDate(version.at)?.toISOString() ?? '',
        })),
      });
    },
  );

  return routes;
}
