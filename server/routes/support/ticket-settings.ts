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

import { TAGS_SETTINGS } from '../../support/resources.js';
import {
  CreateTagInput,
  ReorderTagsInput,
  Tag as TagSchema,
  TagParams,
  UpdateTagInput,
} from './ticket-schemas.js';
import {
  fieldError,
  isVersionConflict,
  iso,
  notFound,
  onDuplicate,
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

// Tags are a settings dictionary: whoever holds the settings item's `read` sees every entry and its `update` changes
// them, so these routes use the collection without a record policy.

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

/** How many tickets use each value of `column`, in one grouped query. */
async function counts(
  connection: DatabaseConnection,
  table: 'ticketTags',
  column: 'tagId',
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

/** Whether another tag has this name, ignoring case. */
async function nameTaken(
  connection: DatabaseConnection,
  name: string,
  exceptId?: string,
): Promise<boolean> {
  const rows = await connection.query
    .selectFrom('tags')
    .select(['id', 'name'])
    .execute();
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
const tagNameTaken = () =>
  fieldError(
    'name',
    'TAG_NAME_TAKEN',
    'Another tag has this name.',
    'ALREADY_EXISTS',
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
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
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
      const record = await database
        .transaction(async (connection) => {
          if (await nameTaken(connection, input.name)) throw tagNameTaken();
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
        })
        .catch(onDuplicate(tagNameTaken));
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
        const record = await database
          .transaction(async (connection) => {
            const tags = connection.repository('tags');
            if (!(await tags.exists({ filter: { id: tagId } })))
              throw tagNotFound(tagId);
            if (input.name && (await nameTaken(connection, input.name, tagId)))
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
          })
          .catch(onDuplicate(tagNameTaken));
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

  return routes;
}
