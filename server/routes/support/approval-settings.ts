import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import {
  APPROVALS_RESOURCE,
  WORKFLOWS_SETTINGS,
} from '../../support/resources.js';
import {
  ApprovalItem as ApprovalItemSchema,
  ApprovalItemsQuery,
  ApproverOption,
  ApproverOptionsQuery,
} from './approval-schemas.js';
import {
  iso,
  requireActionOrSettings,
  requireSettings,
  str,
  text,
  type SupportEnv,
} from './shared.js';

type Row = Record<string, unknown>;
type ItemView = z.infer<typeof ApprovalItemSchema>;

/** `permissionSets.defaultSet` in `server/config/authorization.ts`. */
const DEFAULT_PERMISSION_SET = 'member';

// Approval items are fixed in code (the seeds write them) and read here. Who approves each one is the approval
// lifecycle's `approvers` parameters, edited on the workflow page.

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
    // Fixed in code by the seeds: the approval form's select and the approvers setting read it.
    requireActionOrSettings(
      [{ resource: APPROVALS_RESOURCE, action: 'create' }],
      {
        id: WORKFLOWS_SETTINGS,
        action: 'read',
      },
    ),
    describeRoute({
      'x-agent-read-opt-out':
        'Approval settings: administration only, closed to agent credentials.',
      tags: itemTags,
      summary: 'List approval items',
      operationId: 'listApprovalItems',
      description: `Requires the \`${WORKFLOWS_SETTINGS}\` settings item's \`read\`, or \`${APPROVALS_RESOURCE}\` \`create\` (the approval form). The items in display order, with how many approvals use each; \`enabled=true\` leaves out the disabled ones.`,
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

  // What an approvers setting can name, for its picker: every role, and the people matching `q`. A role's title is
  // returned as stored (a translation reference for the built-in ones) and translated on the page, so `q` matches
  // people only: the roles are few and always listed.
  routes.get(
    '/approvalApproverOptions',
    authenticate,
    authorization,
    requireSettings(WORKFLOWS_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Approval settings: administration only, closed to agent credentials.',
      tags: itemTags,
      summary: 'List what an approvers setting can name',
      operationId: 'listApprovalApproverOptions',
      description: `Requires the \`${WORKFLOWS_SETTINGS}\` settings item's \`read\`. Every role, then enabled people (never customer accounts) matching \`q\` by name or email, at most 50. \`ids\` returns just those entries instead.`,
      responses: {
        '200': dataResponse(ApproverOption.array()),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ApproverOptionsQuery),
    async (c) => {
      const { q, ids } = c.req.valid('query');
      const wanted = ids
        ? ids
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)
        : null;
      const roleKeys = wanted
        ?.filter((id) => id.startsWith('role:'))
        .map((id) => id.slice(5));
      const userIds = wanted
        ?.filter((id) => id.startsWith('user:'))
        .map((id) => id.slice(5));
      // Every account, customers included, holds the default set (`server/config/authorization.ts`) without an
      // assignment of its own, so naming it would resolve to nobody it means.
      let roles = root()
        .query.selectFrom('authorizationPermissionSets')
        .select(['key', 'title'])
        .where('key', '!=', DEFAULT_PERMISSION_SET)
        .orderBy('key', 'asc')
        .limit(500);
      if (roleKeys)
        roles = roleKeys.length
          ? roles.where('key', 'in', roleKeys)
          : roles.where('key', '=', '');
      let people = root()
        .query.selectFrom('user')
        .select(['id', 'name'])
        .where('kind', '=', 'person')
        .where('disabledAt', 'is', null)
        .where('deletedAt', 'is', null)
        .where((eb) =>
          eb(
            'id',
            'not in',
            eb
              .selectFrom('contacts')
              .select('userId')
              .where('userId', 'is not', null),
          ),
        )
        .orderBy('name', 'asc')
        .limit(50);
      if (userIds)
        people = userIds.length
          ? people.where('id', 'in', userIds)
          : people.where('id', '=', '');
      else if (q) {
        // Lower-cased on both sides: LIKE ignores case on SQLite and MySQL but not on PostgreSQL.
        const pattern = `%${q.toLowerCase()}%`;
        people = people.where((eb) =>
          eb.or([
            eb(eb.fn.lower('name'), 'like', pattern),
            eb(eb.fn.lower('email'), 'like', pattern),
          ]),
        );
      }
      const [roleRows, personRows] = await Promise.all([
        roles.execute(),
        people.execute(),
      ]);
      return c.json({
        data: [
          ...roleRows.map((row) => ({
            id: `role:${str(row.key)}`,
            type: 'role' as const,
            name: null,
            title: titleOf(row.title),
          })),
          ...personRows.map((row) => ({
            id: `user:${str(row.id)}`,
            type: 'user' as const,
            name: str(row.name),
            title: null,
          })),
        ],
      });
    },
  );

  return routes;
}

/** A stored title: text, or a translation reference stored as JSON. */
function titleOf(value: unknown): string | { key: string; ns?: string } | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object') return value as { key: string; ns?: string };
  if (typeof value !== 'string') return null;
  const raw = value;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && 'key' in parsed)
      return parsed as { key: string; ns?: string };
    if (typeof parsed === 'string') return parsed;
  } catch {
    // Plain text.
  }
  return raw;
}
