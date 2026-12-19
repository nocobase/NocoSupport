import { randomUUID } from 'node:crypto';

import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import {
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
  listResponse,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { TICKETS_RESOURCE } from '../../support/resources.js';
import {
  openTicketRanks,
  companiesByOwner,
  rankedCompanies,
  ticketActivityRanks,
  serviceStateCondition,
  serviceSummariesOf,
  ticketStatsOf,
} from './company-overview.js';
import { ticketPolicy } from './ticket-access.js';
import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import {
  companyLogos,
  deleteFiles,
  FILES_COLLECTION,
  type CompanyLogoView,
} from '../../support/files.js';
import { linkedinPath, linkedinUrl } from '../../support/linkedin.js';
import { closeCompanyPortal } from '../../support/portal.js';
import { isSubdivision } from '../../support/geography.js';
import { isCountryCode } from '../../support/values.js';
import {
  CompanyDetail,
  CompanyListItem,
  CompanyOptionsQuery,
  CompanyParams,
  CompanySummary,
  Company as CompanySchema,
  CreateCompanyInput,
  ListCompaniesQuery,
  UpdateCompanyInput,
} from './schemas.js';
import {
  allOf,
  type Condition,
  authorizeAction,
  fieldError,
  isActiveUser,
  isVersionConflict,
  iso,
  ListMeta,
  notFound,
  ownerInvalid,
  policyOf,
  precondition,
  presentValues,
  recordChanged,
  requireAction,
  str,
  text,
  userIdOf,
  userNames,
  type SupportEnv,
  type UserRef,
} from './shared.js';

type CompanyView = z.infer<typeof CompanySchema>;
type CompanySummaryView = z.infer<typeof CompanySummary>;
type Row = Record<string, unknown>;

const RESOURCE = 'support.companies';
const tags = ['Companies'];

type Logos = Map<string, CompanyLogoView>;

export function companyView(
  row: Row,
  owners: Map<string, UserRef>,
  logos: Logos,
): CompanyView {
  return {
    ...companySummaryView(row, owners, logos),
    address: text(row.address),
    website: text(row.website),
    linkedin: text(row.linkedin),
    employees: text(row.employees) as CompanyView['employees'],
    annualRevenue: revenueText(row.annualRevenue),
    currency: text(row.currency) as CompanyView['currency'],
    description: text(row.description),
    shareTickets: Boolean(row.shareTickets),
    createdAt: iso(row.createdAt),
    version: Number(row.version),
  };
}

/** A decimal as the database answers it (text or number), as two-decimal text; null when there is none. */
function revenueText(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : null;
}

function companySummaryView(
  row: Row,
  owners: Map<string, UserRef>,
  logos: Logos,
): CompanySummaryView {
  const ownerId = str(row.ownerId);
  return {
    id: str(row.id),
    name: str(row.name),
    shortName: text(row.shortName),
    logo: logos.get(str(row.id)) ?? null,
    type: text(row.type) as CompanyView['type'],
    industry: text(row.industry) as CompanyView['industry'],
    country: text(row.country),
    state: text(row.state),
    city: text(row.city),
    ownerId,
    owner: owners.get(ownerId) ?? null,
    status: str(row.status) as CompanyView['status'],
    updatedAt: iso(row.updatedAt),
  };
}

/** A search finds a company by its name or its short name. */
const nameMatches = (f: Parameters<Condition>[0], q: string) =>
  f.or([
    f.string('name').includes(q, { mode: 'insensitive' }),
    f.string('shortName').includes(q, { mode: 'insensitive' }),
  ]);

const companyNotFound = (id: string) =>
  notFound('COMPANY_NOT_FOUND', `Company ${id} was not found.`);

async function readCompany(
  database: DatabaseManager,
  authz: AuthorizationContext,
  id: string,
): Promise<CompanyView | undefined> {
  const view = await authorizeAction(
    authz,
    { resource: RESOURCE, action: 'view' },
    ['companies'],
  );
  if (!view.policies) return undefined;
  const row = await database
    .repository('companies')
    .withPolicy(view.policies.companies)
    .findOne({ filter: { id } });
  if (!row) return undefined;
  return companyView(
    row,
    await userNames(database, [row.ownerId]),
    await companyLogos(database.connection(), [row]),
  );
}

/** Whether `action` reaches this company under the caller's grants. */
async function canReach(
  database: DatabaseManager,
  authz: AuthorizationContext,
  action: string,
  id: string,
): Promise<boolean> {
  const result = await authorizeAction(authz, { resource: RESOURCE, action }, [
    'companies',
  ]);
  if (!result.policies) return false;
  return database
    .repository('companies')
    .withPolicy(result.policies.companies)
    .exists({ filter: { id } });
}

/** How many rows of a child collection belong to the company, as far as the caller may view them. */
async function childCount(
  database: DatabaseManager,
  authz: AuthorizationContext,
  resource: string,
  collection: 'contacts' | 'companyServices' | 'tickets',
  companyId: string,
  /** Narrows what is counted, such as the contacts with portal access. */
  where: Record<string, unknown> = {},
): Promise<number | null> {
  const result = await authorizeAction(authz, { resource, action: 'view' }, [
    collection,
  ]);
  if (!result.policies) return null;
  return database
    .repository(collection)
    .withPolicy(result.policies[collection])
    .count({ filter: { ...where, companyId } });
}

export function companyRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
  accounts: UserAdministrationService,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();

  routes.get(
    '/companies',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'view' }, ['companies']),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List companies',
      operationId: 'listCompanies',
      description:
        'Requires `support.companies` `view`. Each company carries its open-ticket counts (`ticketStats`, counting only the tickets the caller may view; null without `support.tickets` `view`) and where its service stands (`service`, null without `support.companyServices` `view`). `sort=attention` and `sort=openTickets` order by those counts.',
      responses: {
        '200': listResponse(CompanyListItem, ListMeta),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ListCompaniesQuery),
    async (c) => {
      const { page, pageSize, q, type, status, ownerId, service, sort, order } =
        c.req.valid('query');
      const authz = c.get('authz');
      const now = new Date();
      const where = allOf([
        q && ((f) => nameMatches(f, q)),
        type && ((f) => f.string('type').eq(type)),
        status && ((f) => f.string('status').eq(status)),
        ownerId && ((f) => f.string('ownerId').eq(ownerId)),
        service && (await serviceStateCondition(database, authz, service)),
      ]);
      const companies = database
        .repository('companies')
        .withPolicy(policyOf(c, 'companies'));
      const offset = (page - 1) * pageSize;
      const ticketView = await ticketPolicy(authz, 'view');
      const ranked =
        sort === 'attention' ||
        sort === 'openTickets' ||
        sort === 'lastTicketActivity';
      const [rows, total] = await Promise.all([
        sort === 'owner'
          ? companiesByOwner(
              companies,
              where.filter,
              async (ids) =>
                new Map(
                  [...(await userNames(database, ids))].map(([id, user]) => [
                    id,
                    user.name,
                  ]),
                ),
              order,
              offset,
              pageSize,
            )
          : ranked && ticketView
            ? (sort === 'lastTicketActivity'
                ? ticketActivityRanks(database, ticketView)
                : openTicketRanks(database, ticketView, now)
              ).then((ranks) =>
                rankedCompanies(
                  companies,
                  where.filter,
                  ranks,
                  sort,
                  order,
                  offset,
                  pageSize,
                ),
              )
            : companies.findMany({
                ...where,
                // Without ticket `view` there is nothing to count by: the latest updated first.
                sort: ranked
                  ? (s) => [s.field('updatedAt').desc(), s.field('id').asc()]
                  : (s) => [
                      s.field(sort)[order]().nullsLast(),
                      s.field('id').asc(),
                    ],
                limit: pageSize,
                offset,
              }),
        companies.count(where),
      ]);
      const ids = rows.map((row) => str(row.id));
      const [owners, logos, stats, services] = await Promise.all([
        userNames(
          database,
          rows.map((row) => row.ownerId),
        ),
        companyLogos(database.connection(), rows),
        ticketStatsOf(database, ticketView, ids, now),
        serviceSummariesOf(database, authz, ids),
      ]);
      return c.json({
        data: rows.map((row) => ({
          ...companySummaryView(row, owners, logos),
          ticketStats: stats?.get(str(row.id)) ?? null,
          service: services?.get(str(row.id)) ?? null,
        })),
        meta: { page, pageSize, total },
      });
    },
  );

  routes.get(
    '/companies/:companyId',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'view' }, ['companies']),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'Get a company',
      operationId: 'getCompany',
      description:
        'Requires `support.companies` `view`. The contact, portal contact, service and ticket counts follow the caller’s own view permissions.',
      responses: {
        '200': dataResponse(CompanyDetail),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The company does not exist (`COMPANY_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', CompanyParams),
    async (c) => {
      const { companyId } = c.req.valid('param');
      const authz = c.get('authz');
      const row = await database
        .repository('companies')
        .withPolicy(policyOf(c, 'companies'))
        .findOne({ filter: { id: companyId } });
      if (!row) throw companyNotFound(companyId);
      const [
        owners,
        logos,
        contactCount,
        portalContactCount,
        serviceCount,
        ticketCount,
        edit,
        remove,
      ] = await Promise.all([
        userNames(database, [row.ownerId]),
        companyLogos(database.connection(), [row]),
        childCount(database, authz, 'support.contacts', 'contacts', companyId),
        // Turning access on creates the contact's account, so these are the contacts who can sign in.
        childCount(database, authz, 'support.contacts', 'contacts', companyId, {
          portalAccess: true,
        }),
        childCount(
          database,
          authz,
          'support.companyServices',
          'companyServices',
          companyId,
        ),
        childCount(database, authz, TICKETS_RESOURCE, 'tickets', companyId),
        canReach(database, authz, 'edit', companyId),
        canReach(database, authz, 'delete', companyId),
      ]);
      return c.json({
        data: {
          ...companyView(row, owners, logos),
          contactCount,
          portalContactCount,
          serviceCount,
          ticketCount,
          can: { edit, delete: remove },
        },
      });
    },
  );

  routes.post(
    '/companies',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'create' }, ['companies']),
    describeRoute({
      tags,
      summary: 'Create a company',
      operationId: 'createCompany',
      description: 'Requires `support.companies` `create`.',
      responses: {
        '201': dataResponse(CompanySchema, 'The created company.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid (`OWNER_INVALID`, `COUNTRY_INVALID`, `STATE_INVALID`, `LINKEDIN_INVALID`, `CURRENCY_REQUIRED`).',
        ),
      },
    }),
    apiValidator('json', CreateCompanyInput),
    async (c) => {
      const input = c.req.valid('json');
      if (!(await isActiveUser(database, input.ownerId))) throw ownerInvalid();
      checkCompanyFields(input);
      const now = new Date();
      const { record } = await database
        .repository('companies')
        .withPolicy(policyOf(c, 'companies'))
        .createOne({
          values: {
            id: randomUUID(),
            name: input.name,
            shortName: input.shortName ?? null,
            type: input.type ?? null,
            industry: input.industry ?? null,
            country: input.country ?? null,
            state: input.state || null,
            city: input.city || null,
            address: input.address || null,
            website: input.website ?? null,
            // Kept as the page's own address, however it was typed.
            linkedin: input.linkedin ? linkedinUrl(input.linkedin) : null,
            employees: input.employees ?? null,
            // No amount, no currency to keep.
            annualRevenue: input.annualRevenue ?? null,
            currency:
              input.annualRevenue === null || input.annualRevenue === undefined
                ? null
                : (input.currency ?? null),
            description: input.description ?? null,
            ownerId: input.ownerId,
            status: 'active',
            shareTickets: false,
            createdById: userIdOf(c),
            createdAt: now,
            updatedAt: now,
          },
        });
      return c.json(
        {
          // A new company has no logo yet.
          data: companyView(
            record,
            await userNames(database, [record.ownerId]),
            new Map(),
          ),
        },
        201,
      );
    },
  );

  routes.patch(
    '/companies/:companyId',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'edit' }, ['companies']),
    describeRoute({
      tags,
      summary: 'Update a company',
      operationId: 'updateCompany',
      description:
        'Requires `support.companies` `edit`. Send only the fields that change, with the `version` that was read. Making the company inactive turns customer portal access off for all its contacts.',
      responses: {
        '200': dataResponse(CompanySchema, 'The updated company.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid (`OWNER_INVALID`, `COUNTRY_INVALID`, `STATE_INVALID`). When either field in a pair changes, the state must belong to the country and revenue requires a currency (`CURRENCY_REQUIRED`).',
        ),
        '404': apiErrorResponse(
          404,
          'The company does not exist (`COMPANY_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Someone saved the company since it was read (`RECORD_CHANGED`); `metadata.record` is the latest version.',
        ),
      },
    }),
    apiValidator('param', CompanyParams),
    apiValidator('json', UpdateCompanyInput),
    async (c) => {
      const { companyId } = c.req.valid('param');
      const input = c.req.valid('json');
      if (input.ownerId && !(await isActiveUser(database, input.ownerId)))
        throw ownerInvalid();
      const policy = policyOf(c, 'companies');
      const companies = database.repository('companies').withPolicy(policy);
      const current = await companies.findOne({ filter: { id: companyId } });
      if (!current) throw companyNotFound(companyId);
      // Leave untouched pairs alone: older companies may have free-text provinces.
      const location =
        input.country !== undefined || input.state !== undefined
          ? { country: text(current.country), state: text(current.state) }
          : {};
      const revenue =
        input.annualRevenue !== undefined || input.currency !== undefined
          ? {
              annualRevenue: revenueText(current.annualRevenue),
              currency: text(current.currency),
            }
          : {};
      checkCompanyFields({ ...location, ...revenue, ...input });
      const values = presentValues(input, [
        'name',
        'shortName',
        'type',
        'industry',
        'country',
        'state',
        'city',
        'address',
        'website',
        'linkedin',
        'employees',
        'annualRevenue',
        'currency',
        'description',
        'ownerId',
        'status',
        'shareTickets',
      ]);
      for (const key of ['state', 'city', 'address', 'linkedin'] as const)
        if (values[key] === '') values[key] = null;
      // Kept as the page's own address, however it was typed.
      if (typeof values.linkedin === 'string')
        values.linkedin = linkedinUrl(values.linkedin);
      // No amount, no currency to keep.
      if (values.annualRevenue === null) values.currency = null;
      try {
        const record = await database.transaction(async (connection) => {
          const { record } = await connection
            .repository('companies')
            .withPolicy(policy)
            .updateOne({
              filter: { id: companyId },
              ifVersion: input.version,
              values: { ...values, updatedAt: new Date() },
            });
          // An inactive company's contacts no longer sign in to the customer portal.
          if (input.status === 'inactive')
            await closeCompanyPortal(
              connection,
              accounts.withConnection(connection),
              companyId,
            );
          return record;
        });
        return c.json({
          data: companyView(
            record,
            await userNames(database, [record.ownerId]),
            await companyLogos(database.connection(), [record]),
          ),
        });
      } catch (error) {
        if (isVersionConflict(error))
          throw recordChanged(
            await readCompany(database, c.get('authz'), companyId),
          );
        throw error;
      }
    },
  );

  routes.delete(
    '/companies/:companyId',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'delete' }, ['companies']),
    describeRoute({
      tags,
      summary: 'Delete a company',
      operationId: 'deleteCompany',
      description:
        'Requires `support.companies` `delete`. Only a company with no contacts, services or tickets can be deleted.',
      responses: {
        '204': emptyResponse('The company was deleted.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The company still has contacts, services or tickets (`COMPANY_IN_USE`).',
        ),
        '404': apiErrorResponse(
          404,
          'The company does not exist (`COMPANY_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', CompanyParams),
    async (c) => {
      const { companyId } = c.req.valid('param');
      const policy = policyOf(c, 'companies');
      const files = await database.transaction(async (connection) => {
        const companies = connection.repository('companies').withPolicy(policy);
        if (!(await companies.exists({ filter: { id: companyId } })))
          throw companyNotFound(companyId);
        // Whether anything still belongs to the company, whoever may see it: the rows are not disclosed.
        const [contact, service, ticket, apiClient, feishuGroup] =
          await Promise.all([
            connection.query
              .selectFrom('contacts')
              .select('id')
              .where('companyId', '=', companyId)
              .executeTakeFirst(),
            connection.query
              .selectFrom('companyServices')
              .select('id')
              .where('companyId', '=', companyId)
              .executeTakeFirst(),
            connection.query
              .selectFrom('tickets')
              .select('id')
              .where('companyId', '=', companyId)
              .executeTakeFirst(),
            connection.query
              .selectFrom('supportApiClients')
              .select('id')
              .where('companyId', '=', companyId)
              .where('revokedAt', 'is', null)
              .executeTakeFirst(),
            connection.query
              .selectFrom('messagingChats')
              .select('id')
              .where('subjectType', '=', 'company')
              .where('subjectId', '=', companyId)
              .executeTakeFirst(),
          ]);
        if (contact || service || ticket || apiClient || feishuGroup)
          throw precondition(
            'COMPANY_IN_USE',
            'The company still has contacts, services, tickets or API access.',
          );
        // Revoked access is only a record of the company: it goes with it, and its delivery log first.
        const revoked = await connection.query
          .selectFrom('supportApiClients')
          .select('id')
          .where('companyId', '=', companyId)
          .execute();
        if (revoked.length) {
          await connection.query
            .deleteFrom('supportWebhookDeliveries')
            .where(
              'clientId',
              'in',
              revoked.map(({ id }) => String(id)),
            )
            .execute();
          await connection.query
            .deleteFrom('supportApiRefusals')
            .where(
              'clientId',
              'in',
              revoked.map(({ id }) => String(id)),
            )
            .execute();
        }
        await connection.query
          .deleteFrom('supportApiClients')
          .where('companyId', '=', companyId)
          .execute();
        await companies.deleteOne({ filter: { id: companyId } });
        return connection.query
          .selectFrom(FILES_COLLECTION)
          .select(['id', 'key'])
          .where('ownerType', 'in', ['companyLogo', 'company'])
          .where('ownerId', '=', companyId)
          .execute();
      });
      await deleteFiles(database.connection(), files);
      return c.body(null, 204);
    },
  );

  routes.get(
    '/companyOptions',
    authenticate,
    authorization,
    requireAction({ resource: 'support.contacts', action: 'create' }, [
      'companies',
    ]),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List companies to add a contact to',
      operationId: 'listCompanyOptions',
      description:
        'Active companies only, each with its owner, whom a new contact belongs to by default. Requires `support.contacts` `create`.',
      responses: {
        '200': dataResponse(
          CompanySummary.pick({
            id: true,
            name: true,
            owner: true,
            logo: true,
          }).array(),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', CompanyOptionsQuery),
    async (c) => {
      const { q, limit } = c.req.valid('query');
      const rows = await database
        .repository('companies')
        .withPolicy(policyOf(c, 'companies'))
        .findMany({
          filter: (f) =>
            f.and([
              f.string('status').eq('active'),
              ...(q ? [nameMatches(f, q)] : []),
            ]),
          sort: (s) => [s.field('name').asc(), s.field('id').asc()],
          limit,
        });
      const owners = await userNames(
        database,
        rows.map((row) => row.ownerId),
      );
      const logos = await companyLogos(database.connection(), rows);
      return c.json({
        data: rows.map((row) => ({
          id: str(row.id),
          name: str(row.name),
          owner: owners.get(str(row.ownerId)) ?? null,
          logo: logos.get(str(row.id)) ?? null,
        })),
      });
    },
  );

  return routes;
}

/** The checks a company's particulars take beyond their shapes, when it is created and when they change. */
function checkCompanyFields(input: {
  readonly country?: string | null;
  readonly state?: string | null;
  readonly linkedin?: string | null;
  readonly annualRevenue?: string | number | null;
  readonly currency?: string | null;
}): void {
  if (input.country && !isCountryCode(input.country))
    throw fieldError('country', 'COUNTRY_INVALID', 'Unknown country code.');
  // A province or state is one of the country's, including when only one field changed.
  if (
    input.state &&
    !(input.country && isSubdivision(input.country, input.state))
  )
    throw fieldError(
      'state',
      'STATE_INVALID',
      "Not one of the country's subdivisions.",
    );
  // A company's LinkedIn is its company (or school, or showcase) page, not a person's profile.
  // Checked as it is kept: the page's own address, which must fit its column once encoded.
  if (
    input.linkedin &&
    !(
      linkedinPath(input.linkedin).startsWith('company/') &&
      linkedinUrl(input.linkedin)
    )
  )
    throw fieldError(
      'linkedin',
      'LINKEDIN_INVALID',
      'Not a LinkedIn company page address.',
    );
  // The amount and its currency go together: an amount needs a currency.
  if (
    input.annualRevenue !== null &&
    input.annualRevenue !== undefined &&
    !input.currency
  )
    throw fieldError(
      'currency',
      'CURRENCY_REQUIRED',
      'An annual revenue needs its currency.',
    );
}
