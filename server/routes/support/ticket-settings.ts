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

import {
  TAGS_SETTINGS,
  TICKET_STATUSES_SETTINGS,
} from '../../support/resources.js';
import { SCHEDULED_SUBSTATUS, type TicketState } from '../../support/values.js';
import {
  CreateSubstatusInput,
  CreateTagInput,
  ReorderTagsInput,
  Substatus as SubstatusSchema,
  SubstatusParams,
  Tag as TagSchema,
  TagParams,
  UpdateSubstatusInput,
  UpdateTagInput,
} from './ticket-schemas.js';
import {
  fieldError,
  isVersionConflict,
  iso,
  notFound,
  precondition,
  presentValues,
  recordChanged,
  requireSettings,
  str,
  text,
  type SupportEnv,
} from './shared.js';

type Row = Record<string, unknown>;
type TagView = z.infer<typeof TagSchema>;
type SubstatusView = z.infer<typeof SubstatusSchema>;

// Tags and ticket sub-statuses are settings dictionaries: whoever holds the settings item's `read` sees every entry
// and its `update` changes them, so these routes use the collections without a record policy.

function tagView(row: Row, ticketCount: number): TagView {
  return {
    id: str(row.id),
    name: str(row.name),
    color: str(row.color) as TagView['color'],
    description: text(row.description),
    sort: Number(row.sort),
    enabled: Boolean(row.enabled),
    ticketCount,
    updatedAt: iso(row.updatedAt),
    version: Number(row.version),
  };
}

function substatusView(row: Row, ticketCount: number): SubstatusView {
  return {
    id: str(row.id),
    status: str(row.status) as TicketState,
    key: str(row.key),
    name: text(row.name),
    builtIn: Boolean(row.builtIn),
    isDefault: Boolean(row.isDefault),
    needsPausedUntil: row.key === SCHEDULED_SUBSTATUS,
    sort: Number(row.sort),
    enabled: Boolean(row.enabled),
    ticketCount,
    updatedAt: iso(row.updatedAt),
    version: Number(row.version),
  };
}

/** How many tickets use each value of `column`, in one grouped query. */
async function counts(
  connection: DatabaseConnection,
  table: 'ticketTags' | 'tickets',
  column: 'tagId' | 'substatusId',
  ids?: readonly string[],
): Promise<Map<string, number>> {
  let query = connection.query
    .selectFrom(table)
    .select((eb) => [column, eb.fn.countAll<number>().as('count')])
    .groupBy(column);
  if (ids) query = query.where(column, 'in', [...ids]);
  const rows = await query.execute();
  return new Map(rows.map((row) => [str(row[column]), Number(row.count)]));
}

/** Whether another row of `table` has this name, ignoring case, among the rows `scope` selects. */
async function nameTaken(
  connection: DatabaseConnection,
  table: 'tags' | 'ticketSubstatuses',
  name: string,
  exceptId?: string,
  status?: TicketState,
): Promise<boolean> {
  let query = connection.query.selectFrom(table).select(['id', 'name']);
  if (status) query = query.where('status', '=', status);
  const rows = await query.execute();
  const wanted = name.toLocaleLowerCase();
  return rows.some(
    (row) =>
      str(row.id) !== exceptId &&
      typeof row.name === 'string' &&
      row.name.toLocaleLowerCase() === wanted,
  );
}

const tagNotFound = (id: string) =>
  notFound('TAG_NOT_FOUND', `Tag ${id} was not found.`);
const substatusNotFound = (id: string) =>
  notFound('SUBSTATUS_NOT_FOUND', `Sub-status ${id} was not found.`);
const tagNameTaken = () =>
  fieldError(
    'name',
    'TAG_NAME_TAKEN',
    'Another tag has this name.',
    'ALREADY_EXISTS',
  );
const substatusNameTaken = () =>
  fieldError(
    'name',
    'SUBSTATUS_NAME_TAKEN',
    'Another sub-status of this status has this name.',
    'ALREADY_EXISTS',
  );
const defaultRequired = () =>
  precondition(
    'DEFAULT_REQUIRED',
    'Each status needs one enabled default sub-status: make another one the default first.',
  );

export function ticketSettingsRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();

  // Tags

  const tagsRead = requireSettings(TAGS_SETTINGS, 'read');
  const tagsUpdate = requireSettings(TAGS_SETTINGS, 'update');
  const tagTags = ['Ticket tags'];
  const tagDescription = (action: 'read' | 'update') =>
    `Requires the \`${TAGS_SETTINGS}\` settings item's \`${action}\`.`;

  const readTag = async (id: string): Promise<TagView | undefined> => {
    const row = await root().repository('tags').findOne({ filter: { id } });
    if (!row) return undefined;
    return tagView(
      row,
      (await counts(root(), 'ticketTags', 'tagId', [id])).get(id) ?? 0,
    );
  };

  /** Every tag in display order, with how many tickets carry it. */
  const listTags = async (): Promise<TagView[]> => {
    const rows = await root()
      .repository('tags')
      .findMany({
        sort: (s) => [
          s.field('sort').asc(),
          s.field('name').asc(),
          s.field('id').asc(),
        ],
        limit: 1000,
      });
    const used = await counts(root(), 'ticketTags', 'tagId');
    return rows.map((row) => tagView(row, used.get(str(row.id)) ?? 0));
  };

  routes.get(
    '/tags',
    authenticate,
    authorization,
    tagsRead,
    describeRoute({
      tags: tagTags,
      summary: 'List ticket tags',
      operationId: 'listTags',
      description: `${tagDescription('read')} Every tag, enabled or not, in display order, with how many tickets carry it.`,
      responses: {
        '200': listResponse(TagSchema),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const data = await listTags();
      return c.json({ data, meta: { total: data.length } });
    },
  );

  routes.post(
    '/tags/reorder',
    authenticate,
    authorization,
    tagsUpdate,
    describeRoute({
      tags: tagTags,
      summary: 'Reorder the ticket tags',
      operationId: 'reorderTags',
      description: `${tagDescription('update')} Send every tag in the new order with the version that was read; all move or none does.`,
      responses: {
        '200': listResponse(TagSchema),
        ...apiErrorResponses,
        '409': apiErrorResponse(
          409,
          'A tag changed, was added or was deleted since the list was read (`RECORD_CHANGED`); nothing moved, and `metadata.record` is the latest list.',
        ),
      },
    }),
    apiValidator('json', ReorderTagsInput),
    async (c) => {
      const { order } = c.req.valid('json');
      const moved = await database
        .transaction(async (connection) => {
          const current = await connection.query
            .selectFrom('tags')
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
            await connection.repository('tags').updateOne({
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
      const data = await listTags();
      if (!moved) throw recordChanged(data);
      return c.json({ data, meta: { total: data.length } });
    },
  );

  routes.post(
    '/tags',
    authenticate,
    authorization,
    tagsUpdate,
    describeRoute({
      tags: tagTags,
      summary: 'Create a ticket tag',
      operationId: 'createTag',
      description: tagDescription('update'),
      responses: {
        '201': dataResponse(TagSchema, 'The created tag.'),
        ...apiErrorResponses,
        '409': apiErrorResponse(
          409,
          'Another tag has this name (`TAG_NAME_TAKEN`).',
        ),
      },
    }),
    apiValidator('json', CreateTagInput),
    async (c) => {
      const input = c.req.valid('json');
      const record = await database.transaction(async (connection) => {
        if (await nameTaken(connection, 'tags', input.name))
          throw tagNameTaken();
        const now = new Date();
        const { record } = await connection.repository('tags').createOne({
          values: {
            id: randomUUID(),
            name: input.name,
            color: input.color,
            description: input.description || null,
            sort: input.sort,
            enabled: input.enabled,
            createdAt: now,
            updatedAt: now,
          },
        });
        return record;
      });
      return c.json({ data: tagView(record, 0) }, 201);
    },
  );

  routes.patch(
    '/tags/:tagId',
    authenticate,
    authorization,
    tagsUpdate,
    describeRoute({
      tags: tagTags,
      summary: 'Update a ticket tag',
      operationId: 'updateTag',
      description: `${tagDescription('update')} Send the fields that change with the \`version\` that was read. A disabled tag stays on the tickets that carry it and is no longer offered.`,
      responses: {
        '200': dataResponse(TagSchema, 'The updated tag.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The tag does not exist (`TAG_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Another tag has this name (`TAG_NAME_TAKEN`), or someone saved the tag since it was read (`RECORD_CHANGED`).',
        ),
      },
    }),
    apiValidator('param', TagParams),
    apiValidator('json', UpdateTagInput),
    async (c) => {
      const { tagId } = c.req.valid('param');
      const input = c.req.valid('json');
      try {
        const record = await database.transaction(async (connection) => {
          const tags = connection.repository('tags');
          if (!(await tags.exists({ filter: { id: tagId } })))
            throw tagNotFound(tagId);
          if (
            input.name &&
            (await nameTaken(connection, 'tags', input.name, tagId))
          )
            throw tagNameTaken();
          const values = presentValues(input, [
            'name',
            'color',
            'description',
            'sort',
            'enabled',
          ]);
          if (values.description === '') values.description = null;
          const { record } = await tags.updateOne({
            filter: { id: tagId },
            ifVersion: input.version,
            values: { ...values, updatedAt: new Date() },
          });
          return record;
        });
        const used = await counts(root(), 'ticketTags', 'tagId', [tagId]);
        return c.json({ data: tagView(record, used.get(tagId) ?? 0) });
      } catch (error) {
        if (isVersionConflict(error)) throw recordChanged(await readTag(tagId));
        throw error;
      }
    },
  );

  routes.delete(
    '/tags/:tagId',
    authenticate,
    authorization,
    tagsUpdate,
    describeRoute({
      tags: tagTags,
      summary: 'Delete a ticket tag',
      operationId: 'deleteTag',
      description: `${tagDescription('update')} Only a tag no ticket carries can be deleted; disable one in use instead.`,
      responses: {
        '204': emptyResponse('The tag was deleted.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(400, 'Tickets carry the tag (`TAG_IN_USE`).'),
        '404': apiErrorResponse(
          404,
          'The tag does not exist (`TAG_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TagParams),
    async (c) => {
      const { tagId } = c.req.valid('param');
      await database.transaction(async (connection) => {
        const tags = connection.repository('tags');
        if (!(await tags.exists({ filter: { id: tagId } })))
          throw tagNotFound(tagId);
        const used = await connection.query
          .selectFrom('ticketTags')
          .select('id')
          .where('tagId', '=', tagId)
          .executeTakeFirst();
        if (used)
          throw precondition(
            'TAG_IN_USE',
            'Tickets carry this tag; disable it instead.',
          );
        await tags.deleteOne({ filter: { id: tagId } });
      });
      return c.body(null, 204);
    },
  );

  // Sub-statuses

  const statusesRead = requireSettings(TICKET_STATUSES_SETTINGS, 'read');
  const statusesUpdate = requireSettings(TICKET_STATUSES_SETTINGS, 'update');
  const substatusTags = ['Ticket statuses'];
  const substatusDescription = (action: 'read' | 'update') =>
    `Requires the \`${TICKET_STATUSES_SETTINGS}\` settings item's \`${action}\`.`;

  const readSubstatus = async (
    id: string,
  ): Promise<SubstatusView | undefined> => {
    const row = await root()
      .repository('ticketSubstatuses')
      .findOne({ filter: { id } });
    if (!row) return undefined;
    return substatusView(
      row,
      (await counts(root(), 'tickets', 'substatusId', [id])).get(id) ?? 0,
    );
  };

  /** Makes `id` the only default of its status. */
  const makeDefault = async (
    connection: DatabaseConnection,
    status: TicketState,
    id: string,
  ) => {
    const others = await connection.query
      .selectFrom('ticketSubstatuses')
      .select('id')
      .where('status', '=', status)
      .where('isDefault', '=', true)
      .where('id', '!=', id)
      .execute();
    for (const other of others)
      await connection.repository('ticketSubstatuses').updateOne({
        filter: { id: str(other.id) },
        values: { isDefault: false, updatedAt: new Date() },
      });
  };

  routes.get(
    '/ticketSubstatuses',
    authenticate,
    authorization,
    statusesRead,
    describeRoute({
      tags: substatusTags,
      summary: 'List ticket sub-statuses',
      operationId: 'listTicketSubstatuses',
      description: `${substatusDescription('read')} Every sub-status of every status, in display order, with how many tickets are in it.`,
      responses: {
        '200': listResponse(SubstatusSchema),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const rows = await root()
        .repository('ticketSubstatuses')
        .findMany({
          sort: (s) => [
            s.field('status').asc(),
            s.field('sort').asc(),
            s.field('id').asc(),
          ],
          limit: 1000,
        });
      const used = await counts(root(), 'tickets', 'substatusId');
      return c.json({
        data: rows.map((row) => substatusView(row, used.get(str(row.id)) ?? 0)),
        meta: { total: rows.length },
      });
    },
  );

  routes.post(
    '/ticketSubstatuses',
    authenticate,
    authorization,
    statusesUpdate,
    describeRoute({
      tags: substatusTags,
      summary: 'Create a ticket sub-status',
      operationId: 'createTicketSubstatus',
      description: `${substatusDescription('update')} A custom sub-status of one status. Making it the default makes the previous default an ordinary one.`,
      responses: {
        '201': dataResponse(SubstatusSchema, 'The created sub-status.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A default sub-status must be enabled (`DEFAULT_REQUIRED`).',
        ),
        '409': apiErrorResponse(
          409,
          'Another sub-status of the status has this name (`SUBSTATUS_NAME_TAKEN`).',
        ),
      },
    }),
    apiValidator('json', CreateSubstatusInput),
    async (c) => {
      const input = c.req.valid('json');
      if (input.isDefault && !input.enabled) throw defaultRequired();
      const record = await database.transaction(async (connection) => {
        if (
          await nameTaken(
            connection,
            'ticketSubstatuses',
            input.name,
            undefined,
            input.status,
          )
        )
          throw substatusNameTaken();
        const id = randomUUID();
        if (input.isDefault) await makeDefault(connection, input.status, id);
        const now = new Date();
        const { record } = await connection
          .repository('ticketSubstatuses')
          .createOne({
            values: {
              id,
              status: input.status,
              key: `custom-${id.slice(0, 8)}`,
              name: input.name,
              builtIn: false,
              isDefault: input.isDefault,
              sort: input.sort,
              enabled: input.enabled,
              createdAt: now,
              updatedAt: now,
            },
          });
        return record;
      });
      return c.json({ data: substatusView(record, 0) }, 201);
    },
  );

  routes.patch(
    '/ticketSubstatuses/:substatusId',
    authenticate,
    authorization,
    statusesUpdate,
    describeRoute({
      tags: substatusTags,
      summary: 'Update a ticket sub-status',
      operationId: 'updateTicketSubstatus',
      description: `${substatusDescription('update')} Rename, reorder, enable or disable, or make it its status's default. A built-in can be renamed (null restores its label) but its status and key never change; the default cannot be disabled.`,
      responses: {
        '200': dataResponse(SubstatusSchema, 'The updated sub-status.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The change would leave the status without an enabled default (`DEFAULT_REQUIRED`), would make `scheduled` the default (`DEFAULT_NEEDS_TIME`), or a custom sub-status lost its name (`INVALID_INPUT`).',
        ),
        '404': apiErrorResponse(
          404,
          'The sub-status does not exist (`SUBSTATUS_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Another sub-status of the status has this name (`SUBSTATUS_NAME_TAKEN`), or someone saved it since it was read (`RECORD_CHANGED`).',
        ),
      },
    }),
    apiValidator('param', SubstatusParams),
    apiValidator('json', UpdateSubstatusInput),
    async (c) => {
      const { substatusId } = c.req.valid('param');
      const input = c.req.valid('json');
      try {
        const record = await database.transaction(async (connection) => {
          const repository = connection.repository('ticketSubstatuses');
          const current = await repository.findOne({
            filter: { id: substatusId },
          });
          if (!current) throw substatusNotFound(substatusId);
          const status = str(current.status) as TicketState;
          if (input.name === null && !current.builtIn)
            throw fieldError(
              'name',
              'INVALID_INPUT',
              'A custom sub-status needs a name.',
            );
          if (
            input.name &&
            (await nameTaken(
              connection,
              'ticketSubstatuses',
              input.name,
              substatusId,
              status,
            ))
          )
            throw substatusNameTaken();
          const enabled = input.enabled ?? Boolean(current.enabled);
          const isDefault = input.isDefault ?? Boolean(current.isDefault);
          if (isDefault && !enabled) throw defaultRequired();
          if (input.isDefault && current.key === SCHEDULED_SUBSTATUS)
            throw precondition(
              'DEFAULT_NEEDS_TIME',
              'A sub-status that waits until a time cannot be the default.',
            );
          if (input.isDefault && !current.isDefault)
            await makeDefault(connection, status, substatusId);
          const values = presentValues(input, [
            'name',
            'sort',
            'enabled',
            'isDefault',
          ]);
          const { record } = await repository.updateOne({
            filter: { id: substatusId },
            ifVersion: input.version,
            values: { ...values, updatedAt: new Date() },
          });
          return record;
        });
        const used = await counts(root(), 'tickets', 'substatusId', [
          substatusId,
        ]);
        return c.json({
          data: substatusView(record, used.get(substatusId) ?? 0),
        });
      } catch (error) {
        if (isVersionConflict(error))
          throw recordChanged(await readSubstatus(substatusId));
        throw error;
      }
    },
  );

  routes.delete(
    '/ticketSubstatuses/:substatusId',
    authenticate,
    authorization,
    statusesUpdate,
    describeRoute({
      tags: substatusTags,
      summary: 'Delete a ticket sub-status',
      operationId: 'deleteTicketSubstatus',
      description: `${substatusDescription('update')} Only a custom sub-status that is not the default and no ticket is in; disable one in use instead.`,
      responses: {
        '204': emptyResponse('The sub-status was deleted.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A built-in (`SUBSTATUS_BUILT_IN`), the default (`DEFAULT_REQUIRED`), or one tickets are in (`SUBSTATUS_IN_USE`).',
        ),
        '404': apiErrorResponse(
          404,
          'The sub-status does not exist (`SUBSTATUS_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', SubstatusParams),
    async (c) => {
      const { substatusId } = c.req.valid('param');
      await database.transaction(async (connection) => {
        const repository = connection.repository('ticketSubstatuses');
        const current = await repository.findOne({
          filter: { id: substatusId },
        });
        if (!current) throw substatusNotFound(substatusId);
        if (current.builtIn)
          throw precondition(
            'SUBSTATUS_BUILT_IN',
            'A built-in sub-status cannot be deleted; disable it instead.',
          );
        if (current.isDefault) throw defaultRequired();
        const used = await connection.query
          .selectFrom('tickets')
          .select('id')
          .where('substatusId', '=', substatusId)
          .executeTakeFirst();
        if (used)
          throw precondition(
            'SUBSTATUS_IN_USE',
            'Tickets are in this sub-status; disable it instead.',
          );
        await repository.deleteOne({ filter: { id: substatusId } });
      });
      return c.body(null, 204);
    },
  );

  return routes;
}
