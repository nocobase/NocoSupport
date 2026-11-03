import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';

import { subdivisionsOf } from '../../support/geography.js';
import {
  Assignee,
  AssigneesQuery,
  Subdivision,
  SubdivisionsQuery,
} from './schemas.js';
import { notCustomer, requireAction, type SupportEnv } from './shared.js';

/**
 * The people who may own a company or a contact: enabled persons, by name. Anyone who may create or edit either
 * reads it, without needing the user administration the users plugin's own options require.
 */
export function assigneeRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  routes.get(
    '/supportAssignees',
    authenticate,
    authorization,
    requireAction(
      [
        { resource: 'support.companies', action: 'create' },
        { resource: 'support.companies', action: 'edit' },
        { resource: 'support.contacts', action: 'create' },
        { resource: 'support.contacts', action: 'edit' },
        { resource: 'support.tickets', action: 'view' },
        { resource: 'support.tickets', action: 'create' },
        { resource: 'support.tickets', action: 'handle' },
        { resource: 'support.tickets', action: 'assign' },
      ],
      [],
    ),
    describeRoute({
      tags: ['Companies'],
      summary: 'List the people who can own companies, contacts and tickets',
      operationId: 'listSupportAssignees',
      description:
        'Enabled people by name, at most `limit` (50 by default), matching `q` by name or email. Requires `create` or `edit` of `support.companies` or `support.contacts`, or any action of `support.tickets` (owners, participants and the owner filter).',
      responses: {
        '200': dataResponse(Assignee.array()),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', AssigneesQuery),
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
        // A `%` or `_` the person typed widens the match a little; it reveals nothing beyond the list itself.
        const pattern = `%${q}%`;
        query = query.where((eb) =>
          eb.or([eb('name', 'like', pattern), eb('email', 'like', pattern)]),
        );
      }
      const rows = await query.orderBy('name', 'asc').limit(limit).execute();
      return c.json({
        data: rows.map((row) => ({
          id: String(row.id),
          name: String(row.name),
        })),
      });
    },
  );
  routes.get(
    '/supportSubdivisions',
    authenticate,
    authorization,
    requireAction([{ resource: 'support.companies', action: 'view' }], []),
    describeRoute({
      tags: ['Companies'],
      summary: "List a country's provinces or states",
      operationId: 'listSupportSubdivisions',
      description:
        "A company's province or state is chosen from its country's ISO 3166-2 subdivisions, by code, and shown by name. Requires `support.companies` `view`. An unknown country has none.",
      responses: {
        '200': dataResponse(Subdivision.array()),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', SubdivisionsQuery),
    (c) => c.json({ data: subdivisionsOf(c.req.valid('query').country) }),
  );
  return routes;
}
