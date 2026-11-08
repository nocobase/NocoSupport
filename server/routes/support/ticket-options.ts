import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';

import {
  ASSIGNMENT_RULES_SETTINGS,
  TICKETS_RESOURCE,
} from '../../support/resources.js';
import { companyLogos } from '../../support/files.js';
import {
  SCHEDULED_SUBSTATUS,
  TICKET_STATES,
  type TicketState,
} from '../../support/values.js';
import {
  CompanyOption,
  CompanyOptionsQuery,
  ContactOption,
  ContactOptionsQuery,
  ServiceFilterOption,
  TicketOptions,
} from './ticket-schemas.js';
import {
  requireAction,
  requireActionOrSettings,
  str,
  text,
  type SupportEnv,
} from './shared.js';

const tags = ['Tickets'];
const ticketActions = (['view', 'create', 'handle'] as const).map((action) => ({
  resource: TICKETS_RESOURCE,
  action,
}));

/**
 * What ticket forms and filters choose from: enabled tags and sub-statuses, companies, a company's employed
 * contacts and the services. Anyone who may view tickets reads them, without the customers feature's permissions;
 * they disclose names only.
 */
export function ticketOptionRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const allowed = requireAction(ticketActions, []);
  const description =
    'Requires `support.tickets` `view`, `create` or `handle`.';
  // The tags and services are also what an auto-assignment rule's conditions choose from: its editor reads them
  // with the rules' settings item alone.
  const allowedForRules = requireActionOrSettings(ticketActions, {
    id: ASSIGNMENT_RULES_SETTINGS,
    action: 'read',
  });
  const rulesDescription = `Requires \`support.tickets\` \`view\`, \`create\` or \`handle\`, or the \`${ASSIGNMENT_RULES_SETTINGS}\` settings item's \`read\`.`;
  const query = () => database.connection().query;

  routes.get(
    '/ticketOptions',
    authenticate,
    authorization,
    allowedForRules,
    describeRoute({
      tags,
      summary: 'List the tags and sub-statuses tickets can use',
      operationId: 'getTicketOptions',
      description: `${rulesDescription} Enabled tags and enabled sub-statuses by status, in display order.`,
      responses: {
        '200': dataResponse(TicketOptions),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const [tagRows, substatusRows] = await Promise.all([
        query()
          .selectFrom('tags')
          .select(['id', 'name', 'color', 'description'])
          .where('enabled', '=', true)
          .orderBy('sort', 'asc')
          .orderBy('name', 'asc')
          .execute(),
        query()
          .selectFrom('ticketSubstatuses')
          .select(['id', 'key', 'name', 'status', 'isDefault'])
          .where('enabled', '=', true)
          .orderBy('sort', 'asc')
          .orderBy('id', 'asc')
          .execute(),
      ]);
      const substatuses = Object.fromEntries(
        TICKET_STATES.map((state) => [
          state,
          substatusRows
            .filter((row) => row.status === state)
            .map((row) => ({
              id: str(row.id),
              key: str(row.key),
              name: text(row.name),
              status: str(row.status) as TicketState,
              needsPausedUntil: row.key === SCHEDULED_SUBSTATUS,
              isDefault: Boolean(row.isDefault),
            })),
        ]),
      ) as Record<TicketState, never[]>;
      return c.json({
        data: {
          tags: tagRows.map((row) => ({
            id: str(row.id),
            name: str(row.name),
            color: str(row.color) as 'gray',
            description: text(row.description),
          })),
          substatuses,
        },
      });
    },
  );

  routes.get(
    '/ticketOptions/companies',
    authenticate,
    authorization,
    allowed,
    describeRoute({
      tags,
      summary: 'List companies for ticket forms and filters',
      operationId: 'listTicketCompanyOptions',
      description: `${description} Active companies by name; \`includeInactive=true\` adds the inactive ones, for filters.`,
      responses: {
        '200': dataResponse(CompanyOption.array()),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', CompanyOptionsQuery),
    async (c) => {
      const { q, limit, includeInactive } = c.req.valid('query');
      let rows = query()
        .selectFrom('companies')
        .select(['id', 'name', 'shortName', 'status', 'logoFileId']);
      if (includeInactive !== 'true')
        rows = rows.where('status', '=', 'active');
      if (q)
        rows = rows.where((eb) =>
          eb.or([
            eb('name', 'like', `%${q}%`),
            eb('shortName', 'like', `%${q}%`),
          ]),
        );
      const result = await rows.orderBy('name', 'asc').limit(limit).execute();
      const logos = await companyLogos(database.connection(), result);
      return c.json({
        data: result.map((row) => ({
          id: str(row.id),
          name: str(row.name),
          shortName: row.shortName ? str(row.shortName) : null,
          logo: logos.get(str(row.id)) ?? null,
          status:
            row.status === 'inactive'
              ? ('inactive' as const)
              : ('active' as const),
        })),
      });
    },
  );

  routes.get(
    '/ticketOptions/contacts',
    authenticate,
    authorization,
    allowed,
    describeRoute({
      tags,
      summary: 'List a company’s contacts for ticket forms',
      operationId: 'listTicketContactOptions',
      description: `${description} The company’s employed contacts by name.`,
      responses: {
        '200': dataResponse(ContactOption.array()),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ContactOptionsQuery),
    async (c) => {
      const { q, limit, companyId } = c.req.valid('query');
      let rows = query()
        .selectFrom('contacts')
        .select(['id', 'name', 'email', 'phone', 'jobTitle'])
        .where('companyId', '=', companyId)
        .where('employed', '=', true);
      if (q) rows = rows.where('name', 'like', `%${q}%`);
      const result = await rows.orderBy('name', 'asc').limit(limit).execute();
      return c.json({
        data: result.map((row) => ({
          id: str(row.id),
          name: str(row.name),
          email: text(row.email),
          phone: text(row.phone),
          jobTitle: text(row.jobTitle),
        })),
      });
    },
  );

  routes.get(
    '/ticketOptions/services',
    authenticate,
    authorization,
    allowedForRules,
    describeRoute({
      tags,
      summary: 'List the services, for the ticket filter',
      operationId: 'listTicketServiceFilterOptions',
      description: `${rulesDescription} Every service of the catalog, disabled ones included (\`enabled\`), in catalog order.`,
      responses: {
        '200': dataResponse(ServiceFilterOption.array()),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const rows = await query()
        .selectFrom('services')
        .select(['id', 'name', 'enabled', 'isDefault'])
        .orderBy('sort', 'asc')
        .orderBy('name', 'asc')
        .execute();
      return c.json({
        data: rows.map((row) => ({
          id: str(row.id),
          name: str(row.name),
          enabled: Boolean(row.enabled),
          isDefault: Boolean(row.isDefault),
        })),
      });
    },
  );

  return routes;
}
