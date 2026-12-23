import { randomUUID } from 'node:crypto';

import {
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { SERVICES_SETTINGS } from '../../support/resources.js';
import { serviceWarnBefore } from '../../support/sla.js';
import { applyServiceWarnings } from '../../support/tickets.js';
import {
  PRIORITIES,
  type SlaTargets,
  TARGET_KINDS,
} from '../../support/values.js';
import {
  ListServicesQuery,
  ReorderServicesInput,
  Service as ServiceSchema,
  ServiceInput,
  ServiceParams,
  UpdateServiceInput,
} from './schemas.js';
import {
  fieldError,
  isVersionConflict,
  iso,
  notFound,
  onDuplicate,
  precondition,
  recordChanged,
  requireSettings,
  text,
  str,
  type SupportEnv,
} from './shared.js';

type ServiceView = z.infer<typeof ServiceSchema>;
type Input = z.infer<typeof ServiceInput>;
type Row = Record<string, unknown>;

const tags = ['Service catalog'];

// The catalog is a settings item: whoever holds its `read` or `update` sees or changes every service, so these
// routes check the settings item and use the collection without a record policy.

function serviceView(row: Row, companyCount: number): ServiceView {
  return {
    id: str(row.id),
    name: str(row.name),
    description: text(row.description),
    sort: Number(row.sort),
    enabled: Boolean(row.enabled),
    isDefault: Boolean(row.isDefault),
    hoursMode: row.hoursMode === 'custom' ? 'custom' : 'always',
    workDays: Array.isArray(row.workDays) ? row.workDays.map(Number) : null,
    dayStart: text(row.dayStart),
    dayEnd: text(row.dayEnd),
    timezone: text(row.timezone),
    warnBefore: serviceWarnBefore(
      row.warnBefore as SlaTargets | null,
      Number(row.warnPercent),
      row.targets as SlaTargets,
    ),
    targets: row.targets as SlaTargets,
    companyCount,
    updatedAt: iso(row.updatedAt),
    version: Number(row.version),
  };
}

/** How many companies use each service, in one grouped query. */
async function companyCounts(
  database: DatabaseManager,
  serviceIds?: readonly string[],
): Promise<Map<string, number>> {
  const groups = await database.repository('companyServices').groupBy({
    by: ['serviceId', 'companyId'],
    aggregate: (a) => ({ rows: a.count() }),
    ...(serviceIds
      ? {
          filter: (f) =>
            f.or(serviceIds.map((id) => f.string('serviceId').eq(id))),
        }
      : {}),
  });
  const counts = new Map<string, number>();
  for (const group of groups) {
    const id = str(group.serviceId);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The stored working hours: checked for a custom schedule, cleared for 24×7. */
function hoursValues(input: Input): Record<string, unknown> {
  if (input.hoursMode === 'always')
    return {
      hoursMode: 'always',
      workDays: null,
      dayStart: null,
      dayEnd: null,
      timezone: null,
    };
  const workDays = [...new Set(input.workDays ?? [])].sort();
  if (!workDays.length)
    throw fieldError(
      'workDays',
      'WORK_DAYS_REQUIRED',
      'Choose at least one working day.',
    );
  if (!input.dayStart)
    throw fieldError(
      'dayStart',
      'DAY_START_REQUIRED',
      'Enter when the working day starts.',
    );
  if (!input.dayEnd)
    throw fieldError(
      'dayEnd',
      'DAY_END_REQUIRED',
      'Enter when the working day ends.',
    );
  if (input.dayEnd <= input.dayStart)
    throw fieldError(
      'dayEnd',
      'DAY_END_BEFORE_START',
      'The working day must end after it starts.',
    );
  if (!input.timezone || !isTimeZone(input.timezone))
    throw fieldError(
      'timezone',
      'TIMEZONE_INVALID',
      'Choose a valid time zone.',
    );
  return {
    hoursMode: 'custom',
    workDays,
    dayStart: input.dayStart,
    dayEnd: input.dayEnd,
    timezone: input.timezone,
  };
}

function serviceValues(input: Input): Record<string, unknown> {
  if (input.isDefault && !input.enabled)
    throw fieldError(
      'enabled',
      'DEFAULT_MUST_BE_ENABLED',
      'The default service must be enabled.',
    );
  for (const priority of PRIORITIES)
    for (const kind of TARGET_KINDS) {
      const warn = input.warnBefore[priority]?.[kind] ?? null;
      const target = input.targets[priority]?.[kind] ?? null;
      if (warn !== null && (target === null || warn >= target))
        throw fieldError(
          `warnBefore.${priority}.${kind}`,
          'WARN_NOT_BEFORE_TARGET',
          'A warning needs its target, and must be shorter than it.',
        );
    }
  return {
    name: input.name,
    description: input.description || null,
    ...(input.sort === undefined ? {} : { sort: input.sort }),
    enabled: input.enabled,
    isDefault: input.isDefault,
    warnBefore: input.warnBefore,
    targets: input.targets,
    ...hoursValues(input),
  };
}

async function nameTaken(
  connection: DatabaseConnection,
  name: string,
  exceptId?: string,
): Promise<boolean> {
  let query = connection.query
    .selectFrom('services')
    .select('id')
    .where('name', '=', name);
  if (exceptId) query = query.where('id', '!=', exceptId);
  return Boolean(await query.executeTakeFirst());
}

const nameTakenError = () =>
  fieldError(
    'name',
    'SERVICE_NAME_TAKEN',
    'Another service has this name.',
    'ALREADY_EXISTS',
  );

const defaultRequired = () =>
  precondition(
    'DEFAULT_SERVICE_REQUIRED',
    'There must be one default service: make another service the default first.',
  );

const serviceNotFound = (id: string) =>
  notFound('SERVICE_NOT_FOUND', `Service ${id} was not found.`);

/** Makes every other service an ordinary one, so `exceptId` is the only default. */
async function clearOtherDefaults(
  connection: DatabaseConnection,
  exceptId: string,
): Promise<void> {
  const others = await connection.query
    .selectFrom('services')
    .select('id')
    .where('isDefault', '=', true)
    .where('id', '!=', exceptId)
    .execute();
  for (const other of others)
    await connection.repository('services').updateOne({
      filter: { id: str(other.id) },
      values: { isDefault: false, updatedAt: new Date() },
    });
}

async function readService(
  database: DatabaseManager,
  id: string,
): Promise<ServiceView | undefined> {
  const row = await database.repository('services').findOne({ filter: { id } });
  if (!row) return undefined;
  const counts = await companyCounts(database, [id]);
  return serviceView(row, counts.get(id) ?? 0);
}

/** The whole catalog in its order, as the list shows it. */
async function listCatalog(database: DatabaseManager): Promise<ServiceView[]> {
  const rows = await database.repository('services').findMany({
    sort: (s) => [
      s.field('sort').asc(),
      s.field('name').asc(),
      s.field('id').asc(),
    ],
    limit: 500,
  });
  const counts = await companyCounts(database);
  return rows.map((row) => serviceView(row, counts.get(str(row.id)) ?? 0));
}

export function serviceRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const read = requireSettings(SERVICES_SETTINGS, 'read');
  const update = requireSettings(SERVICES_SETTINGS, 'update');
  const description = (action: 'read' | 'update') =>
    `Requires the \`${SERVICES_SETTINGS}\` settings item's \`${action}\`.`;

  routes.get(
    '/services',
    authenticate,
    authorization,
    read,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List the service catalog',
      operationId: 'listServices',
      description: description('read'),
      responses: {
        '200': dataResponse(ServiceSchema.array()),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ListServicesQuery),
    async (c) => {
      const { q, sort, order } = c.req.valid('query');
      const rows = await database.repository('services').findMany({
        ...(q
          ? {
              filter: (f) =>
                f.string('name').includes(q, { mode: 'insensitive' }),
            }
          : {}),
        sort: (s) =>
          sort === 'updatedAt'
            ? [s.field('updatedAt')[order](), s.field('id').asc()]
            : [
                s.field('sort')[order](),
                s.field('name').asc(),
                s.field('id').asc(),
              ],
        limit: 500,
      });
      const counts = await companyCounts(database);
      const views = rows.map((row) =>
        serviceView(row, counts.get(str(row.id)) ?? 0),
      );
      if (sort === 'companyCount')
        views.sort((a, b) =>
          order === 'asc'
            ? a.companyCount - b.companyCount
            : b.companyCount - a.companyCount,
        );
      return c.json({ data: views });
    },
  );

  routes.get(
    '/services/:serviceId',
    authenticate,
    authorization,
    read,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'Get a service',
      operationId: 'getService',
      description: description('read'),
      responses: {
        '200': dataResponse(ServiceSchema),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The service does not exist (`SERVICE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', ServiceParams),
    async (c) => {
      const { serviceId } = c.req.valid('param');
      const view = await readService(database, serviceId);
      if (!view) throw serviceNotFound(serviceId);
      return c.json({ data: view });
    },
  );

  routes.post(
    '/services',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Create a service',
      operationId: 'createService',
      description: `${description('update')} The first service, or one marked default, becomes the only default.`,
      responses: {
        '201': dataResponse(ServiceSchema, 'The created service.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid (`DAY_END_BEFORE_START`, `WORK_DAYS_REQUIRED`, …).',
        ),
        '409': apiErrorResponse(
          409,
          'Another service has this name (`SERVICE_NAME_TAKEN`).',
        ),
      },
    }),
    apiValidator('json', ServiceInput),
    async (c) => {
      const input = c.req.valid('json');
      const values = serviceValues(input);
      const id = randomUUID();
      const record = await database
        .transaction(async (connection) => {
          if (await nameTaken(connection, input.name)) throw nameTakenError();
          const anyDefault = await connection.query
            .selectFrom('services')
            .select('id')
            .where('isDefault', '=', true)
            .executeTakeFirst();
          if (!anyDefault) {
            if (!input.enabled) throw defaultRequired();
            values.isDefault = true;
          }
          if (values.isDefault) await clearOtherDefaults(connection, id);
          if (values.sort === undefined) {
            // Last in the catalog's order.
            const last = await connection.query
              .selectFrom('services')
              .select('sort')
              .orderBy('sort', 'desc')
              .limit(1)
              .executeTakeFirst();
            values.sort = (last ? Number(last.sort) : 0) + 10;
          }
          const now = new Date();
          const { record } = await connection.repository('services').createOne({
            values: { ...values, id, createdAt: now, updatedAt: now },
          });
          return record;
        })
        .catch(onDuplicate(nameTakenError));
      return c.json({ data: serviceView(record, 0) }, 201);
    },
  );

  routes.post(
    '/services/reorder',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Reorder the service catalog',
      operationId: 'reorderServices',
      description: `${description('update')} Send every service in the new order with the version that was read; all move or none does.`,
      responses: {
        '200': dataResponse(
          ServiceSchema.array(),
          'The catalog in its new order.',
        ),
        ...apiErrorResponses,
        '409': apiErrorResponse(
          409,
          'A service changed, was added or was deleted since the catalog was read (`RECORD_CHANGED`); nothing moved, and `metadata.record` is the latest catalog.',
        ),
      },
    }),
    apiValidator('json', ReorderServicesInput),
    async (c) => {
      const { order } = c.req.valid('json');
      const moved = await database
        .transaction(async (connection) => {
          const current = await connection.query
            .selectFrom('services')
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
            await connection.repository('services').updateOne({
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
      const catalog = await listCatalog(database);
      if (!moved) throw recordChanged(catalog);
      return c.json({ data: catalog });
    },
  );

  routes.patch(
    '/services/:serviceId',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Update a service',
      operationId: 'updateService',
      description: `${description('update')} Send the whole service with the \`version\` that was read. Making it the default makes the previous default an ordinary service. Its warnings also apply to its unfinished tickets at once; its time limits apply only to tickets created afterwards.`,
      responses: {
        '200': dataResponse(ServiceSchema, 'The updated service.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid, or the update would leave no default service (`DEFAULT_SERVICE_REQUIRED`).',
        ),
        '404': apiErrorResponse(
          404,
          'The service does not exist (`SERVICE_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Another service has this name (`SERVICE_NAME_TAKEN`), or someone saved the service since it was read (`RECORD_CHANGED`).',
        ),
      },
    }),
    apiValidator('param', ServiceParams),
    apiValidator('json', UpdateServiceInput),
    async (c) => {
      const { serviceId } = c.req.valid('param');
      const { version, ...input } = c.req.valid('json');
      const values = serviceValues(input);
      try {
        const record = await database
          .transaction(async (connection) => {
            const current = await connection
              .repository('services')
              .findOne({ filter: { id: serviceId } });
            if (!current) throw serviceNotFound(serviceId);
            if (current.isDefault && !input.isDefault) throw defaultRequired();
            if (await nameTaken(connection, input.name, serviceId))
              throw nameTakenError();
            if (input.isDefault && !current.isDefault)
              await clearOtherDefaults(connection, serviceId);
            const { record } = await connection
              .repository('services')
              .updateOne({
                filter: { id: serviceId },
                ifVersion: version,
                values: { ...values, updatedAt: new Date() },
              });
            await applyServiceWarnings(connection, serviceId, input.warnBefore);
            return record;
          })
          .catch(onDuplicate(nameTakenError));
        const counts = await companyCounts(database, [serviceId]);
        return c.json({
          data: serviceView(record, counts.get(serviceId) ?? 0),
        });
      } catch (error) {
        if (isVersionConflict(error))
          throw recordChanged(await readService(database, serviceId));
        throw error;
      }
    },
  );

  routes.delete(
    '/services/:serviceId',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Delete a service',
      operationId: 'deleteService',
      description: `${description('update')} A service a company or a ticket uses, or the default service, cannot be deleted.`,
      responses: {
        '204': emptyResponse('The service was deleted.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Companies or tickets use the service (`SERVICE_IN_USE`), or it is the default (`DEFAULT_SERVICE_REQUIRED`).',
        ),
        '404': apiErrorResponse(
          404,
          'The service does not exist (`SERVICE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', ServiceParams),
    async (c) => {
      const { serviceId } = c.req.valid('param');
      await database.transaction(async (connection) => {
        const current = await connection
          .repository('services')
          .findOne({ filter: { id: serviceId } });
        if (!current) throw serviceNotFound(serviceId);
        if (current.isDefault) throw defaultRequired();
        // A ticket keeps the service it was opened under, also once its company no longer has it.
        for (const collection of ['companyServices', 'tickets'] as const) {
          const used = await connection.query
            .selectFrom(collection)
            .select('id')
            .where('serviceId', '=', serviceId)
            .executeTakeFirst();
          if (used)
            throw precondition(
              'SERVICE_IN_USE',
              'Companies or tickets use this service; disable it instead.',
            );
        }
        await connection
          .repository('services')
          .deleteOne({ filter: { id: serviceId } });
      });
      return c.body(null, 204);
    },
  );

  return routes;
}
