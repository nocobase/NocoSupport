import { randomUUID } from 'node:crypto';

import {
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
  listResponse,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { amountOf } from '../../lifecycles/approvals.js';
import { amountText, ruleOf } from '../../support/approvals.js';
import {
  APPROVAL_RULES_SETTINGS,
  APPROVALS_RESOURCE,
} from '../../support/resources.js';
import { activeUsers, userNames } from '../../support/tickets.js';
import {
  ApprovalItem as ApprovalItemSchema,
  ApprovalItemsQuery,
  ApprovalRule as ApprovalRuleSchema,
  ApprovalRuleInput,
  ApprovalRuleParams,
  UpdateApprovalRuleInput,
  ReorderApprovalRulesInput,
} from './approval-schemas.js';
import {
  fieldError,
  isVersionConflict,
  iso,
  notFound,
  presentValues,
  recordChanged,
  requireActionOrSettings,
  requireSettings,
  str,
  text,
  type SupportEnv,
} from './shared.js';

type Row = Record<string, unknown>;
type ItemView = z.infer<typeof ApprovalItemSchema>;
type RuleView = z.infer<typeof ApprovalRuleSchema>;

// Approval items and approval rules are settings: whoever holds the settings item's `read` sees every entry, its
// `update` changes them. Rules live in this application-owned collection rather than as lifecycle parameters: they
// are an ordered list of rows, each with its own version, not one group of fields. An approval keeps the approver
// its rule gave it at submission; editing a rule affects later submissions only.

function itemView(row: Row, approvalCount: number): ItemView {
  return {
    id: str(row.id),
    key: str(row.key),
    name: text(row.name),
    builtIn: Boolean(row.builtIn),
    sort: Number(row.sort),
    enabled: Boolean(row.enabled),
    approvalCount,
    updatedAt: iso(row.updatedAt),
    version: Number(row.version),
  };
}

async function approvalCounts(
  connection: DatabaseConnection,
  column: 'itemId',
  ids?: readonly string[],
): Promise<Map<string, number>> {
  let query = connection.query
    .selectFrom('approvals')
    .select((eb) => [column, eb.fn.countAll<number>().as('count')])
    .groupBy(column);
  if (ids) query = query.where(column, 'in', [...ids]);
  const rows = await query.execute();
  return new Map(rows.map((row) => [str(row[column]), Number(row.count)]));
}

/** Rules with their items and approvers, read once for the whole list. */
async function ruleViews(
  connection: DatabaseConnection,
  rows: readonly Row[],
): Promise<RuleView[]> {
  const rules = rows.map((row) => ({ row, rule: ruleOf(row) }));
  const itemIds = [
    ...new Set(rules.map(({ rule }) => rule.itemId).filter(Boolean)),
  ] as string[];
  const approverIds = [...new Set(rules.map(({ rule }) => rule.approverId))];
  const [items, people, active] = await Promise.all([
    itemIds.length
      ? connection.query
          .selectFrom('approvalItems')
          .select(['id', 'key', 'name', 'enabled'])
          .where('id', 'in', itemIds)
          .execute()
      : Promise.resolve([]),
    userNames(connection, approverIds),
    activeUsers(connection, approverIds),
  ]);
  const byId = new Map(items.map((item) => [str(item.id), item]));
  return rules.map(({ row, rule }) => {
    const item = rule.itemId ? byId.get(rule.itemId) : undefined;
    return {
      id: rule.id,
      itemId: rule.itemId,
      item: item
        ? {
            id: str(item.id),
            key: str(item.key),
            name: text(item.name),
            enabled: Boolean(item.enabled),
          }
        : null,
      minAmount: amountText(rule.minAmount),
      approverId: rule.approverId,
      approver: {
        id: rule.approverId,
        name: people.get(rule.approverId)?.name ?? null,
        enabled: active.has(rule.approverId),
      },
      sort: rule.sort,
      enabled: rule.enabled,
      updatedAt: iso(row.updatedAt),
      version: Number(row.version),
    };
  });
}

const ruleNotFound = (id: string) =>
  notFound('APPROVAL_RULE_NOT_FOUND', `Approval rule ${id} was not found.`);

async function checkRuleRefs(
  connection: DatabaseConnection,
  itemId: string | null | undefined,
  approverId: string | undefined,
): Promise<void> {
  if (itemId) {
    const item = await connection.query
      .selectFrom('approvalItems')
      .select('id')
      .where('id', '=', itemId)
      .executeTakeFirst();
    if (!item)
      throw fieldError(
        'itemId',
        'ITEM_INVALID',
        'The approval item does not exist.',
      );
  }
  if (
    approverId &&
    !(await activeUsers(connection, [approverId])).has(approverId)
  )
    throw fieldError(
      'approverId',
      'APPROVER_INVALID',
      'The approver does not exist, is disabled or is not a colleague.',
    );
}

export function approvalSettingsRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();

  // Items

  const itemTags = ['Approval items'];

  routes.get(
    '/approvalItems',
    authenticate,
    authorization,
    // Fixed in code by the seeds: the approval form's select and the rules' select read it.
    requireActionOrSettings(
      [{ resource: APPROVALS_RESOURCE, action: 'create' }],
      {
        id: APPROVAL_RULES_SETTINGS,
        action: 'read',
      },
    ),
    describeRoute({
      tags: itemTags,
      summary: 'List approval items',
      operationId: 'listApprovalItems',
      description: `Requires the \`${APPROVAL_RULES_SETTINGS}\` settings item's \`read\`, or \`${APPROVALS_RESOURCE}\` \`create\` (the approval form). The items in display order, with how many approvals use each; \`enabled=true\` leaves out the disabled ones.`,
      responses: {
        '200': listResponse(ApprovalItemSchema),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ApprovalItemsQuery),
    async (c) => {
      const { enabled } = c.req.valid('query');
      const rows = await root()
        .repository('approvalItems')
        .findMany({
          ...(enabled ? { filter: { enabled: enabled === 'true' } } : {}),
          sort: (s) => [s.field('sort').asc(), s.field('id').asc()],
          limit: 1000,
        });
      const used = await approvalCounts(root(), 'itemId');
      return c.json({
        data: rows.map((row) => itemView(row, used.get(str(row.id)) ?? 0)),
        meta: { total: rows.length },
      });
    },
  );

  // Rules

  const rulesRead = requireSettings(APPROVAL_RULES_SETTINGS, 'read');
  const rulesUpdate = requireSettings(APPROVAL_RULES_SETTINGS, 'update');
  const ruleTags = ['Approval rules'];
  const ruleDescription = (action: 'read' | 'update') =>
    `Requires the \`${APPROVAL_RULES_SETTINGS}\` settings item's \`${action}\`.`;

  const readRule = async (id: string) => {
    const row = await root()
      .repository('approvalRules')
      .findOne({ filter: { id } });
    return row ? (await ruleViews(root(), [row]))[0] : undefined;
  };

  routes.get(
    '/approvalRules',
    authenticate,
    authorization,
    rulesRead,
    describeRoute({
      tags: ruleTags,
      summary: 'List approval rules',
      operationId: 'listApprovalRules',
      description: `${ruleDescription('read')} In matching order: on submission, the first enabled rule whose item and minimum amount match picks the approver, skipping one whose approver is the applicant or can no longer decide.`,
      responses: {
        '200': listResponse(ApprovalRuleSchema),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const rows = await root()
        .repository('approvalRules')
        .findMany({
          sort: (s) => [s.field('sort').asc(), s.field('id').asc()],
          limit: 1000,
        });
      return c.json({
        data: await ruleViews(root(), rows),
        meta: { total: rows.length },
      });
    },
  );

  routes.post(
    '/approvalRules',
    authenticate,
    authorization,
    rulesUpdate,
    describeRoute({
      tags: ruleTags,
      summary: 'Create an approval rule',
      operationId: 'createApprovalRule',
      description: `${ruleDescription('update')} Applies to approvals submitted from now on.`,
      responses: {
        '201': dataResponse(ApprovalRuleSchema, 'The created rule.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The item or the approver is invalid (`ITEM_INVALID`, `APPROVER_INVALID`).',
        ),
      },
    }),
    apiValidator('json', ApprovalRuleInput),
    async (c) => {
      const input = c.req.valid('json');
      await checkRuleRefs(root(), input.itemId, input.approverId);
      const record = await database.transaction(async (connection) => {
        let sort = input.sort;
        if (sort === undefined) {
          const last = await connection.query
            .selectFrom('approvalRules')
            .select((eb) => [eb.fn.max<number>('sort').as('sort')])
            .executeTakeFirst();
          sort =
            last?.sort === null || last?.sort === undefined
              ? 10
              : Number(last.sort) + 10;
        }
        const now = new Date();
        const { record } = await connection
          .repository('approvalRules')
          .createOne({
            values: {
              id: randomUUID(),
              itemId: input.itemId,
              minAmount: amountOf(input.minAmount),
              approverId: input.approverId,
              sort,
              enabled: input.enabled,
              createdAt: now,
              updatedAt: now,
            },
          });
        return record;
      });
      return c.json({ data: (await ruleViews(root(), [record]))[0] }, 201);
    },
  );

  routes.patch(
    '/approvalRules/:ruleId',
    authenticate,
    authorization,
    rulesUpdate,
    describeRoute({
      tags: ruleTags,
      summary: 'Update an approval rule',
      operationId: 'updateApprovalRule',
      description: `${ruleDescription('update')} Send the fields that change with the \`version\` that was read. Approvals already submitted keep their approver.`,
      responses: {
        '200': dataResponse(ApprovalRuleSchema, 'The updated rule.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The item or the approver is invalid (`ITEM_INVALID`, `APPROVER_INVALID`).',
        ),
        '404': apiErrorResponse(
          404,
          'The rule does not exist (`APPROVAL_RULE_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Someone saved the rule since it was read (`RECORD_CHANGED`); `metadata.record` is the latest.',
        ),
      },
    }),
    apiValidator('param', ApprovalRuleParams),
    apiValidator('json', UpdateApprovalRuleInput),
    async (c) => {
      const { ruleId } = c.req.valid('param');
      const input = c.req.valid('json');
      await checkRuleRefs(root(), input.itemId, input.approverId);
      try {
        const repository = root().repository('approvalRules');
        if (!(await repository.exists({ filter: { id: ruleId } })))
          throw ruleNotFound(ruleId);
        const { record } = await repository.updateOne({
          filter: { id: ruleId },
          ifVersion: input.version,
          values: {
            ...presentValues(input, [
              'itemId',
              'approverId',
              'sort',
              'enabled',
            ]),
            ...(input.minAmount === undefined
              ? {}
              : { minAmount: amountOf(input.minAmount) }),
            updatedAt: new Date(),
          },
        });
        return c.json({ data: (await ruleViews(root(), [record]))[0] });
      } catch (error) {
        if (isVersionConflict(error))
          throw recordChanged(await readRule(ruleId));
        throw error;
      }
    },
  );

  const listRules = async () =>
    ruleViews(
      root(),
      await root()
        .repository('approvalRules')
        .findMany({
          sort: (s) => [s.field('sort').asc(), s.field('id').asc()],
          limit: 1000,
        }),
    );

  routes.post(
    '/approvalRules/reorder',
    authenticate,
    authorization,
    rulesUpdate,
    describeRoute({
      tags: ruleTags,
      summary: 'Reorder the approval rules',
      operationId: 'reorderApprovalRules',
      description: `${ruleDescription('update')} Send every rule in the new matching order with the version that was read; all move or none does. Answers the list in its new order.`,
      responses: {
        '200': listResponse(ApprovalRuleSchema),
        ...apiErrorResponses,
        '409': apiErrorResponse(
          409,
          'A rule changed, was added or was deleted since the list was read (`RECORD_CHANGED`); nothing moved, and `metadata.record` is the latest list.',
        ),
      },
    }),
    apiValidator('json', ReorderApprovalRulesInput),
    async (c) => {
      const { order } = c.req.valid('json');
      const moved = await database
        .transaction(async (connection) => {
          const repository = connection.repository('approvalRules');
          const current = await connection.query
            .selectFrom('approvalRules')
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
            await repository.updateOne({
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
      const rules = await listRules();
      if (!moved) throw recordChanged(rules);
      return c.json({ data: rules, meta: { total: rules.length } });
    },
  );

  routes.delete(
    '/approvalRules/:ruleId',
    authenticate,
    authorization,
    rulesUpdate,
    describeRoute({
      tags: ruleTags,
      summary: 'Delete an approval rule',
      operationId: 'deleteApprovalRule',
      description: `${ruleDescription('update')} Approvals it once decided keep their approver.`,
      responses: {
        '204': emptyResponse('The rule was deleted.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The rule does not exist (`APPROVAL_RULE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', ApprovalRuleParams),
    async (c) => {
      const { ruleId } = c.req.valid('param');
      const repository = root().repository('approvalRules');
      if (!(await repository.exists({ filter: { id: ruleId } })))
        throw ruleNotFound(ruleId);
      await repository.deleteOne({ filter: { id: ruleId } });
      return c.body(null, 204);
    },
  );

  return routes;
}
