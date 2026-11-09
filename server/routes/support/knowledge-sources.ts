import { randomUUID } from 'node:crypto';

import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import {
  ApiError,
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
import { z } from 'zod';

import type { SupportKnowledgeSources } from '../../providers/support-knowledge-sources.js';
import {
  FetchRefused,
  parsePublicUrl,
} from '../../support/knowledge-sources/fetch.js';
import {
  FREQUENCIES,
  ABANDONED_AFTER,
  isRunning,
  MOST_PAGES,
  pathsOf,
  SOURCE_KINDS,
} from '../../support/knowledge-sources/sync.js';
import { EXTERNAL_SPACE } from '../../support/knowledge-spaces.js';
import {
  fieldError,
  iso,
  notFound,
  str,
  SUPPORT_DOMAIN,
  text,
  type SupportEnv,
  userIdOf,
} from './shared.js';

// External documents (.agents/rules/knowledge-sources.md): the sites whose pages the help space keeps as articles.
// Reading them needs the knowledge base's `read.all`, changing them its `edit.all`: they write articles into it, as
// whoever saved the source last.

type Row = Record<string, unknown>;
const tags = ['External documents'];

const Source = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  kind: z.enum(SOURCE_KINDS),
  pathPrefix: z.string().nullable(),
  /** Folders left out, one per line. */
  excludePaths: z.string().nullable(),
  frequency: z.enum(FREQUENCIES),
  enabled: z.boolean(),
  folderId: z.string().nullable(),
  status: z.enum(['idle', 'syncing']),
  syncTotal: z.number().int().nullable(),
  syncDone: z.number().int().nullable(),
  lastSyncAt: z.string().nullable(),
  lastOutcome: z.enum(['succeeded', 'partial', 'failed']).nullable(),
  lastError: z.string().nullable(),
  pageCount: z.number().int(),
  failedCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const Page = z.object({
  id: z.string(),
  url: z.string(),
  title: z.string(),
  docId: z.string().nullable(),
  error: z.string().nullable(),
  fetchedAt: z.string().nullable(),
  lastSeenAt: z.string(),
});

const SourceInput = z.object({
  title: z.string().trim().min(1).max(255),
  url: z.string().trim().min(1).max(2048),
  kind: z.enum(SOURCE_KINDS),
  pathPrefix: z.string().trim().max(512).nullable().optional(),
  excludePaths: z.string().trim().max(1024).nullable().optional(),
  frequency: z.enum(FREQUENCIES),
  enabled: z.boolean(),
});

const Params = z.object({ sourceId: z.string().uuid() });
const PageParams = z.object({
  sourceId: z.string().uuid(),
  pageId: z.string().uuid(),
});
const PageHit = Page.extend({
  /** With a search: the words of its text that matched, when its text did. */
  excerpt: z.string().optional(),
});
const PagesQuery = z.object({ q: z.string().trim().max(200).optional() });
const PageContent = Page.extend({
  /** The text kept from the page, as Markdown; null when it could not be read. */
  content: z.string().nullable(),
});

function sourceView(row: Row): z.infer<typeof Source> {
  return {
    id: str(row.id),
    title: str(row.title),
    url: str(row.url),
    kind: str(row.kind) === 'sitemap' ? 'sitemap' : 'page',
    pathPrefix: text(row.pathPrefix),
    excludePaths: text(row.excludePaths),
    frequency: str(row.frequency) === 'weekly' ? 'weekly' : 'daily',
    enabled: Boolean(row.enabled),
    folderId: text(row.folderId),
    // A sync a restart cut short reads as not running, so that it can be started again.
    status: isRunning(row) ? 'syncing' : 'idle',
    syncTotal:
      isRunning(row) && row.syncTotal != null ? Number(row.syncTotal) : null,
    syncDone:
      isRunning(row) && row.syncDone != null ? Number(row.syncDone) : null,
    lastSyncAt: row.lastSyncAt ? iso(row.lastSyncAt) : null,
    lastOutcome: (text(row.lastOutcome) ?? null) as z.infer<
      typeof Source
    >['lastOutcome'],
    lastError: text(row.lastError),
    pageCount: Number(row.pageCount ?? 0),
    failedCount: Number(row.failedCount ?? 0),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

const sourceNotFound = () =>
  notFound('KNOWLEDGE_SOURCE_NOT_FOUND', 'There is no such source.');
const syncing = () =>
  new ApiError({
    status: 'ABORTED',
    reason: 'KNOWLEDGE_SOURCE_SYNCING',
    domain: SUPPORT_DOMAIN,
    message: 'The source is being synced; try again when it is done.',
  });

/** The address as it is stored, or the field's violation. */
function addressOf(value: string): string {
  try {
    return parsePublicUrl(value).href;
  } catch (error) {
    throw fieldError(
      'url',
      error instanceof FetchRefused ? error.code : 'URL_INVALID',
      'Give an http or https address.',
    );
  }
}

/** Folders as stored: one per line, each starting with `/`; null for none. */
const pathsText = (value: string | null | undefined): string | null => {
  const paths = pathsOf(value);
  return paths.length ? paths.join('\n') : null;
};

export function knowledgeSourceRoutes(options: {
  readonly database: DatabaseManager;
  readonly authenticate: MiddlewareHandler;
  readonly authorization: MiddlewareHandler;
  readonly knowledge: () => Knowledge;
  readonly sources: () => SupportKnowledgeSources;
}): Hono<SupportEnv> {
  const { database, authenticate, authorization } = options;
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();
  const kb =
    (action: 'read.all' | 'edit.all'): MiddlewareHandler<SupportEnv> =>
    async (c, next) => {
      await c.get('authz').require({
        resource: { type: 'kb', id: 'kb.knowledge' },
        action,
      });
      return next();
    };
  const read = kb('read.all');
  const update = kb('edit.all');
  const description = (action: 'read' | 'update', more = '') =>
    `Requires the knowledge base's \`${action === 'read' ? 'read.all' : 'edit.all'}\`${more}.`;
  const writeNote = ', since the sync writes as whoever saved the source';

  const find = async (id: string): Promise<Row> => {
    const row = await root()
      .query.selectFrom('supportKnowledgeSources')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
    if (!row) throw sourceNotFound();
    return row;
  };

  routes.get(
    '/knowledgeSources',
    authenticate,
    authorization,
    read,
    describeRoute({
      tags,
      summary: 'List the external document sources',
      operationId: 'listKnowledgeSources',
      description: `${description('read')} Newest first.`,
      responses: { '200': listResponse(Source), ...apiErrorResponses },
    }),
    async (c) => {
      const rows = await root()
        .query.selectFrom('supportKnowledgeSources')
        .selectAll()
        .orderBy('createdAt', 'desc')
        .execute();
      return c.json({
        data: rows.map(sourceView),
        meta: { total: rows.length },
      });
    },
  );

  routes.post(
    '/knowledgeSources',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Add an external document source',
      operationId: 'createKnowledgeSource',
      description: `${description('update', writeNote)}. A \`page\` is one page; a \`sitemap\` is a sitemap's address, or a site's, whose robots.txt names its sitemap; at most ${MOST_PAGES} of its pages under one of \`pathPrefix\`'s folders (any page when empty) and under none of \`excludePaths\`' are kept; each holds folders apart by lines, commas or spaces. A source that is on starts its first sync at once.`,
      responses: { '200': dataResponse(Source), ...apiErrorResponses },
    }),
    apiValidator('json', SourceInput),
    async (c) => {
      const input = c.req.valid('json');
      const now = new Date();
      const id = randomUUID();
      await root()
        .query.insertInto('supportKnowledgeSources')
        .values({
          id,
          title: input.title,
          url: addressOf(input.url),
          kind: input.kind,
          pathPrefix:
            input.kind === 'sitemap' ? pathsText(input.pathPrefix) : null,
          excludePaths:
            input.kind === 'sitemap' ? pathsText(input.excludePaths) : null,
          frequency: input.frequency,
          enabled: input.enabled,
          folderId: null,
          authorId: userIdOf(c),
          status: 'idle',
          syncStartedAt: null,
          lastSyncAt: null,
          lastOutcome: null,
          lastError: null,
          pageCount: 0,
          failedCount: 0,
          createdAt: now,
          updatedAt: now,
        })
        .execute();
      if (input.enabled) await options.sources().start(id);
      return c.json({ data: sourceView(await find(id)) });
    },
  );

  routes.put(
    '/knowledgeSources/:sourceId',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Change an external document source',
      operationId: 'updateKnowledgeSource',
      description: `${description('update', writeNote)}. Its next sync writes as the caller. Refused while it syncs (\`KNOWLEDGE_SOURCE_SYNCING\`).`,
      responses: {
        '200': dataResponse(Source),
        ...apiErrorResponses,
        '409': apiErrorResponse(
          409,
          'It is being synced (`KNOWLEDGE_SOURCE_SYNCING`).',
        ),
      },
    }),
    apiValidator('param', Params),
    apiValidator('json', SourceInput),
    async (c) => {
      const { sourceId } = c.req.valid('param');
      const input = c.req.valid('json');
      const row = await find(sourceId);
      if (isRunning(row)) throw syncing();
      const now = new Date();
      const result = await root()
        .query.updateTable('supportKnowledgeSources')
        .set({
          title: input.title,
          url: addressOf(input.url),
          kind: input.kind,
          pathPrefix:
            input.kind === 'sitemap' ? pathsText(input.pathPrefix) : null,
          excludePaths:
            input.kind === 'sitemap' ? pathsText(input.excludePaths) : null,
          frequency: input.frequency,
          enabled: input.enabled,
          authorId: userIdOf(c),
          // What a sync a restart cut short left goes with it.
          status: 'idle',
          syncStartedAt: null,
          syncTotal: null,
          syncDone: null,
          updatedAt: now,
        })
        .where('id', '=', sourceId)
        .where((eb) =>
          eb.or([
            eb('status', '<>', 'syncing'),
            eb('updatedAt', '<', new Date(now.getTime() - ABANDONED_AFTER)),
          ]),
        )
        .execute();
      if (result.updatedCount !== 1) throw syncing();
      return c.json({ data: sourceView(await find(sourceId)) });
    },
  );

  routes.post(
    '/knowledgeSources/:sourceId/sync',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Sync an external document source now',
      operationId: 'syncKnowledgeSource',
      description: `${description('update')} Starts the sync and answers at once, the source showing \`syncing\`.`,
      responses: {
        '200': dataResponse(Source),
        ...apiErrorResponses,
        '409': apiErrorResponse(
          409,
          'It is already being synced (`KNOWLEDGE_SOURCE_SYNCING`).',
        ),
      },
    }),
    apiValidator('param', Params),
    async (c) => {
      const { sourceId } = c.req.valid('param');
      await find(sourceId);
      if (!(await options.sources().start(sourceId))) throw syncing();
      return c.json({ data: sourceView(await find(sourceId)) });
    },
  );

  routes.post(
    '/knowledgeSources/:sourceId/cancel',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Stop an external document source’s sync',
      operationId: 'cancelKnowledgeSourceSync',
      description: `${description('update')} The source is free at once and the sync stops before its next page; the articles it already wrote stay, nothing is archived, and the last finished sync's outcome stays. Answers the source whether or not a sync was running.`,
      responses: { '200': dataResponse(Source), ...apiErrorResponses },
    }),
    apiValidator('param', Params),
    async (c) => {
      const { sourceId } = c.req.valid('param');
      await find(sourceId);
      await options.sources().cancel(sourceId);
      return c.json({ data: sourceView(await find(sourceId)) });
    },
  );

  routes.get(
    '/knowledgeSources/:sourceId/pages',
    authenticate,
    authorization,
    read,
    describeRoute({
      tags,
      summary: 'List the pages of an external document source',
      operationId: 'listKnowledgeSourcePages',
      description: `${description('read')} What its last sync found: each page, or why it could not be read, in the order the site's menus give them. With \`q\`, only the pages whose title or address holds it, in that order, then those whose text matches it, best first, as agents search them, each with the words that matched.`,
      responses: { '200': listResponse(PageHit), ...apiErrorResponses },
    }),
    apiValidator('param', Params),
    apiValidator('query', PagesQuery),
    async (c) => {
      const { sourceId } = c.req.valid('param');
      const q = c.req.valid('query').q ?? '';
      await find(sourceId);
      const rows = await root()
        .query.selectFrom('supportKnowledgePages')
        .selectAll()
        .where('sourceId', '=', sourceId)
        .orderBy('url', 'asc')
        .execute();
      const data = rows
        .map((row) => ({
          id: str(row.id),
          url: str(row.url),
          title: str(row.title),
          docId: text(row.docId),
          error: text(row.error),
          fetchedAt: row.fetchedAt ? iso(row.fetchedAt) : null,
          lastSeenAt: iso(row.lastSeenAt),
          menuOrder: row.menuOrder == null ? null : Number(row.menuOrder),
        }))
        // In the site's menu order; pages no menu links to come after, by address.
        .sort(
          (a, b) =>
            (a.menuOrder ?? Number.MAX_SAFE_INTEGER) -
              (b.menuOrder ?? Number.MAX_SAFE_INTEGER) ||
            a.url.localeCompare(b.url),
        )
        .map(({ menuOrder: _, ...page }) => page);
      if (!q) return c.json({ data, meta: { total: data.length } });
      const words = q.toLowerCase();
      const named = data.filter((page) =>
        `${page.title} ${page.url}`.toLowerCase().includes(words),
      );
      const byDoc = new Map(
        data.filter((page) => page.docId).map((page) => [page.docId, page]),
      );
      const hits = await options
        .knowledge()
        .docs.searchMany({ userId: userIdOf(c) }, [EXTERNAL_SPACE], q, {
          limit: 50,
        });
      const found: z.infer<typeof PageHit>[] = [...named];
      const shown = new Set(named.map((page) => page.id));
      for (const hit of hits) {
        const page = byDoc.get(hit.docId);
        if (!page || shown.has(page.id)) continue;
        shown.add(page.id);
        found.push({ ...page, excerpt: hit.excerpt });
      }
      return c.json({ data: found, meta: { total: found.length } });
    },
  );

  routes.get(
    '/knowledgeSources/:sourceId/pages/:pageId',
    authenticate,
    authorization,
    read,
    describeRoute({
      tags,
      summary: 'Read what was kept of one page of an external document source',
      operationId: 'getKnowledgeSourcePage',
      description: `${description('read')} The page, and the text its last good read kept, as agents search it.`,
      responses: { '200': dataResponse(PageContent), ...apiErrorResponses },
    }),
    apiValidator('param', PageParams),
    async (c) => {
      const { sourceId, pageId } = c.req.valid('param');
      await find(sourceId);
      const row = await root()
        .query.selectFrom('supportKnowledgePages')
        .selectAll()
        .where('id', '=', pageId)
        .where('sourceId', '=', sourceId)
        .executeTakeFirst();
      if (!row)
        throw notFound(
          'KNOWLEDGE_SOURCE_PAGE_NOT_FOUND',
          'The source has no such page.',
        );
      const docId = text(row.docId);
      const doc = docId
        ? await options
            .knowledge()
            .docs.get({ userId: userIdOf(c) }, docId)
            .catch(() => null)
        : null;
      return c.json({
        data: {
          id: str(row.id),
          url: str(row.url),
          title: str(row.title),
          docId,
          error: text(row.error),
          fetchedAt: row.fetchedAt ? iso(row.fetchedAt) : null,
          lastSeenAt: iso(row.lastSeenAt),
          content: doc?.content ?? null,
        },
      });
    },
  );

  routes.delete(
    '/knowledgeSources/:sourceId',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Remove an external document source',
      operationId: 'deleteKnowledgeSource',
      description: `${description('update', writeNote)}. Agents stop using its pages: what was kept of them goes to the archive of the external documents' space. Refused while it syncs (\`KNOWLEDGE_SOURCE_SYNCING\`).`,
      responses: {
        '204': emptyResponse('Removed.'),
        ...apiErrorResponses,
        '409': apiErrorResponse(
          409,
          'It is being synced (`KNOWLEDGE_SOURCE_SYNCING`).',
        ),
      },
    }),
    apiValidator('param', Params),
    async (c) => {
      const { sourceId } = c.req.valid('param');
      const row = await find(sourceId);
      if (isRunning(row)) throw syncing();
      const docs = options.knowledge().docs;
      const reader = { userId: userIdOf(c) };
      const pages = await root()
        .query.selectFrom('supportKnowledgePages')
        .select(['docId'])
        .where('sourceId', '=', sourceId)
        .execute();
      // Whatever its folder still holds goes too, whether or not a page row points at it, then the folder itself.
      const folderId = str(row.folderId);
      const held = folderId
        ? (await docs.tree(reader, EXTERNAL_SPACE)).spaces
            .flatMap((space) => space.docs)
            .filter((doc) => doc.parentId === folderId)
            .map((doc) => doc.id)
        : [];
      for (const id of [
        ...new Set([...pages.map((page) => str(page.docId)), ...held]),
        folderId,
      ].filter(Boolean)) {
        const doc = await docs.get(reader, id).catch(() => null);
        if (doc && !doc.archivedAt) await docs.archive(reader, id);
      }
      await database.transaction(async (connection) => {
        await connection.query
          .deleteFrom('supportKnowledgePages')
          .where('sourceId', '=', sourceId)
          .execute();
        await connection.query
          .deleteFrom('supportKnowledgeSources')
          .where('id', '=', sourceId)
          .execute();
      });
      return c.body(null, 204);
    },
  );

  return routes;
}
