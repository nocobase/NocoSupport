import { randomUUID } from 'node:crypto';

import {
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
} from '@nocobase/app-server/router';
import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { serviceExpiringDays } from '../../support/settings.js';
import { serviceTermStatus } from '../../support/values.js';
import {
  CompanyParams,
  CompanyService as CompanyServiceSchema,
  CompanyServiceParams,
  CreateCompanyServiceInput,
  ServiceOption,
  UpdateCompanyServiceInput,
} from './schemas.js';
import {
  fieldError,
  findByIds,
  isVersionConflict,
  iso,
  notFound,
  policyOf,
  precondition,
  presentValues,
  recordChanged,
  requireAction,
  userIdOf,
  str,
  type SupportEnv,
} from './shared.js';

type CompanyServiceView = z.infer<typeof CompanyServiceSchema>;
type Row = Record<string, unknown>;

const RESOURCE = 'support.companyServices';
const tags = ['Company services'];

function companyServiceView(
  row: Row,
  services: Map<string, Row>,
  expiringDays: number,
  today?: string,
): CompanyServiceView {
  const serviceId = str(row.serviceId);
  const service = services.get(serviceId);
  const startDate = str(row.startDate);
  const endDate = str(row.endDate);
  return {
    id: str(row.id),
    companyId: str(row.companyId),
    serviceId,
    service: service ? { id: serviceId, name: str(service.name) } : null,
    startDate,
    endDate,
    status: serviceTermStatus({ startDate, endDate }, today, expiringDays),
    updatedAt: iso(row.updatedAt),
    version: Number(row.version),
  };
}

async function withServiceName(
  database: DatabaseManager,
  row: Row,
  servicesPolicy: RepositoryPolicy,
): Promise<CompanyServiceView> {
  const services = await findByIds(
    database.repository('services').withPolicy(servicesPolicy),
    [row.serviceId],
  );
  return companyServiceView(
    row,
    services,
    await serviceExpiringDays(database.connection()),
  );
}

const companyServiceNotFound = (id: string) =>
  notFound('COMPANY_SERVICE_NOT_FOUND', `Company service ${id} was not found.`);

const endBeforeStart = () =>
  fieldError(
    'endDate',
    'END_BEFORE_START',
    'The end date is before the start date.',
  );

/**
 * A company holds one service at a time, which is how a new ticket knows its service. Terms of the same service may
 * overlap, as an early renewal does; to move to another service, the current one must end before the new one starts.
 */
async function requireNoOtherServiceAtThatTime(
  database: DatabaseManager,
  term: {
    readonly companyId: string;
    readonly serviceId: string;
    readonly startDate: string;
    readonly endDate: string;
    readonly exceptId?: string;
  },
): Promise<void> {
  const rows = await database
    .connection()
    .query.selectFrom('companyServices')
    .select(['id', 'serviceId', 'startDate', 'endDate'])
    .where('companyId', '=', term.companyId)
    .execute();
  const day = (value: unknown) => str(value).slice(0, 10);
  const overlaps = rows.some(
    (row) =>
      str(row.id) !== term.exceptId &&
      str(row.serviceId) !== term.serviceId &&
      day(row.startDate) <= day(term.endDate) &&
      day(row.endDate) >= day(term.startDate),
  );
  if (overlaps)
    throw fieldError(
      'startDate',
      'SERVICE_TERM_OVERLAP',
      'Another service of this company covers these dates.',
    );
}

/** The service a company is given or switched to: it must exist and be enabled. */
async function requireEnabledService(
  database: DatabaseManager,
  servicesPolicy: RepositoryPolicy,
  serviceId: string,
): Promise<void> {
  const service = await database
    .repository('services')
    .withPolicy(servicesPolicy)
    .findOne({ filter: { id: serviceId } });
  if (!service)
    throw fieldError(
      'serviceId',
      'SERVICE_NOT_FOUND',
      'The service does not exist.',
    );
  if (!service.enabled)
    throw fieldError(
      'serviceId',
      'SERVICE_DISABLED',
      'The service is disabled.',
    );
}

export function companyServiceRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();

  routes.get(
    '/companies/:companyId/services',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'view' }, [
      'companyServices',
      'companies',
      'services',
    ]),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: "List a company's services",
      operationId: 'listCompanyServices',
      description:
        'Requires `support.companyServices` `view`. Every service of the company, latest end date first.',
      responses: {
        '200': dataResponse(CompanyServiceSchema.array()),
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
      const company = await database
        .repository('companies')
        .withPolicy(policyOf(c, 'companies'))
        .exists({ filter: { id: companyId } });
      if (!company)
        throw notFound(
          'COMPANY_NOT_FOUND',
          `Company ${companyId} was not found.`,
        );
      const rows = await database
        .repository('companyServices')
        .withPolicy(policyOf(c, 'companyServices'))
        .findMany({
          filter: { companyId },
          sort: (s) => [s.field('endDate').desc(), s.field('id').asc()],
          limit: 500,
        });
      const services = await findByIds(
        database.repository('services').withPolicy(policyOf(c, 'services')),
        rows.map((row) => row.serviceId),
      );
      const expiringDays = await serviceExpiringDays(database.connection());
      return c.json({
        data: rows.map((row) =>
          companyServiceView(row, services, expiringDays),
        ),
      });
    },
  );

  routes.post(
    '/companies/:companyId/services',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'create' }, [
      'companyServices',
      'companies',
      'services',
    ]),
    describeRoute({
      tags,
      summary: 'Add a service to a company',
      operationId: 'createCompanyService',
      description: 'Requires `support.companyServices` `create`.',
      responses: {
        '201': dataResponse(CompanyServiceSchema, 'The added service.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The company is inactive (`COMPANY_INACTIVE`), or a field is invalid (`SERVICE_NOT_FOUND`, `SERVICE_DISABLED`, `END_BEFORE_START`, or `SERVICE_TERM_OVERLAP` when another service covers these dates).',
        ),
        '404': apiErrorResponse(
          404,
          'The company does not exist (`COMPANY_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', CompanyParams),
    apiValidator('json', CreateCompanyServiceInput),
    async (c) => {
      const { companyId } = c.req.valid('param');
      const input = c.req.valid('json');
      const company = await database
        .repository('companies')
        .withPolicy(policyOf(c, 'companies'))
        .findOne({ filter: { id: companyId } });
      if (!company)
        throw notFound(
          'COMPANY_NOT_FOUND',
          `Company ${companyId} was not found.`,
        );
      if (company.status !== 'active')
        throw precondition('COMPANY_INACTIVE', 'The company is inactive.');
      await requireEnabledService(
        database,
        policyOf(c, 'services'),
        input.serviceId,
      );
      if (input.endDate < input.startDate) throw endBeforeStart();
      await requireNoOtherServiceAtThatTime(database, {
        companyId,
        serviceId: input.serviceId,
        startDate: input.startDate,
        endDate: input.endDate,
      });
      const now = new Date();
      const { record } = await database
        .repository('companyServices')
        .withPolicy(policyOf(c, 'companyServices'))
        .createOne({
          values: {
            id: randomUUID(),
            companyId,
            serviceId: input.serviceId,
            startDate: input.startDate,
            endDate: input.endDate,
            createdById: userIdOf(c),
            createdAt: now,
            updatedAt: now,
          },
        });
      return c.json(
        {
          data: await withServiceName(
            database,
            record,
            policyOf(c, 'services'),
          ),
        },
        201,
      );
    },
  );

  routes.get(
    '/companyServices/:companyServiceId',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'view' }, [
      'companyServices',
      'services',
    ]),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: "Get one of a company's services",
      operationId: 'getCompanyService',
      description: 'Requires `support.companyServices` `view`.',
      responses: {
        '200': dataResponse(CompanyServiceSchema),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'It does not exist (`COMPANY_SERVICE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', CompanyServiceParams),
    async (c) => {
      const { companyServiceId } = c.req.valid('param');
      const row = await database
        .repository('companyServices')
        .withPolicy(policyOf(c, 'companyServices'))
        .findOne({ filter: { id: companyServiceId } });
      if (!row) throw companyServiceNotFound(companyServiceId);
      return c.json({
        data: await withServiceName(database, row, policyOf(c, 'services')),
      });
    },
  );

  routes.patch(
    '/companyServices/:companyServiceId',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'edit' }, [
      'companyServices',
      'services',
    ]),
    describeRoute({
      tags,
      summary: "Update one of a company's services",
      operationId: 'updateCompanyService',
      description:
        'Requires `support.companyServices` `edit`. Send only the fields that change, with the `version` that was read.',
      responses: {
        '200': dataResponse(CompanyServiceSchema, 'The updated service.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid (`SERVICE_NOT_FOUND`, `SERVICE_DISABLED`, `END_BEFORE_START`, or `SERVICE_TERM_OVERLAP` when another service covers these dates).',
        ),
        '404': apiErrorResponse(
          404,
          'It does not exist (`COMPANY_SERVICE_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Someone saved it since it was read (`RECORD_CHANGED`); `metadata.record` is the latest version.',
        ),
      },
    }),
    apiValidator('param', CompanyServiceParams),
    apiValidator('json', UpdateCompanyServiceInput),
    async (c) => {
      const { companyServiceId } = c.req.valid('param');
      const input = c.req.valid('json');
      const servicesPolicy = policyOf(c, 'services');
      const companyServices = database
        .repository('companyServices')
        .withPolicy(policyOf(c, 'companyServices'));
      const current = await companyServices.findOne({
        filter: { id: companyServiceId },
      });
      if (!current) throw companyServiceNotFound(companyServiceId);
      if (input.serviceId && input.serviceId !== current.serviceId)
        await requireEnabledService(database, servicesPolicy, input.serviceId);
      const startDate = input.startDate ?? str(current.startDate);
      const endDate = input.endDate ?? str(current.endDate);
      if (endDate < startDate) throw endBeforeStart();
      await requireNoOtherServiceAtThatTime(database, {
        companyId: str(current.companyId),
        serviceId: input.serviceId ?? str(current.serviceId),
        startDate,
        endDate,
        exceptId: companyServiceId,
      });
      const values = presentValues(input, [
        'serviceId',
        'startDate',
        'endDate',
      ]);
      try {
        const { record } = await companyServices.updateOne({
          filter: { id: companyServiceId },
          ifVersion: input.version,
          values: { ...values, updatedAt: new Date() },
        });
        return c.json({
          data: await withServiceName(database, record, servicesPolicy),
        });
      } catch (error) {
        if (!isVersionConflict(error)) throw error;
        const latest = await companyServices.findOne({
          filter: { id: companyServiceId },
        });
        throw recordChanged(
          latest
            ? await withServiceName(database, latest, servicesPolicy)
            : null,
        );
      }
    },
  );

  routes.delete(
    '/companyServices/:companyServiceId',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'delete' }, [
      'companyServices',
    ]),
    describeRoute({
      tags,
      summary: "Remove one of a company's services",
      operationId: 'deleteCompanyService',
      description: 'Requires `support.companyServices` `delete`.',
      responses: {
        '204': emptyResponse('It was removed.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'It does not exist (`COMPANY_SERVICE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', CompanyServiceParams),
    async (c) => {
      const { companyServiceId } = c.req.valid('param');
      const policy = policyOf(c, 'companyServices');
      await database.transaction(async (connection) => {
        const companyServices = connection
          .repository('companyServices')
          .withPolicy(policy);
        if (
          !(await companyServices.exists({ filter: { id: companyServiceId } }))
        )
          throw companyServiceNotFound(companyServiceId);
        await companyServices.deleteOne({ filter: { id: companyServiceId } });
      });
      return c.body(null, 204);
    },
  );

  routes.get(
    '/serviceOptions',
    authenticate,
    authorization,
    requireAction(
      [
        { resource: RESOURCE, action: 'create' },
        { resource: RESOURCE, action: 'edit' },
      ],
      ['services'],
    ),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List the services a company can be given',
      operationId: 'listServiceOptions',
      description:
        'Enabled services of the catalog, in catalog order. Requires `support.companyServices` `create` or `edit`.',
      responses: {
        '200': dataResponse(ServiceOption.array()),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const rows = await database
        .repository('services')
        .withPolicy(policyOf(c, 'services'))
        .findMany({
          filter: (f) => f.boolean('enabled').isTrue(),
          sort: (s) => [s.field('sort').asc(), s.field('name').asc()],
          limit: 500,
        });
      return c.json({
        data: rows.map((row) => ({
          id: str(row.id),
          name: str(row.name),
        })),
      });
    },
  );

  return routes;
}
