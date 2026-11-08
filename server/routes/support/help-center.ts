import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono } from 'hono';
import { z } from 'zod';

import {
  HELP_CENTER_READER,
  HELP_SPACE,
} from '../../support/knowledge-spaces.js';
import { readSetting } from '../../support/settings.js';
import { SUPPORT_DOMAIN, type SupportEnv } from './shared.js';

// The help center: what the help space holds, for anyone with no account. It reads as nobody in particular, so even a
// mistake here reaches only what anyone may read, and it says nothing at all until someone turns it on.

const tags = ['Help center'];
const MOST_RESULTS = 20;

const Article = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  folder: z.string().nullable(),
  updatedAt: z.string(),
});

const closed = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'HELP_CENTER_CLOSED',
    domain: SUPPORT_DOMAIN,
    message: 'The help center is not open.',
  });

const notFound = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'HELP_ARTICLE_NOT_FOUND',
    domain: SUPPORT_DOMAIN,
    message: 'There is no such article.',
  });

export function helpCenterRoutes(
  database: DatabaseManager,
  knowledge: () => Knowledge,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const requireOpen = async () => {
    const { values } = await readSetting(database.connection(), 'helpCenter');
    if (!values.enabled) throw closed();
  };

  routes.get(
    '/publicHelp',
    describeRoute({
      tags,
      summary: 'List the help center’s articles',
      operationId: 'listPublicHelpArticles',
      description:
        'Public. With `q`, the articles matching it, best first. Answers `HELP_CENTER_CLOSED` while it is not open.',
      responses: {
        '200': dataResponse(z.array(Article)),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({ q: z.string().trim().max(200).optional() }),
    ),
    async (c) => {
      await requireOpen();
      const { q } = c.req.valid('query');
      const docs = knowledge().docs;
      const tree = await docs.tree(HELP_CENTER_READER, HELP_SPACE);
      const all = tree.spaces.flatMap((space) => space.docs);
      const titles = new Map(all.map((doc) => [doc.id, doc.title]));
      const articles = all.filter((doc) => doc.kind === 'article');
      const view = (doc: (typeof articles)[number]) => ({
        id: doc.id,
        title: doc.title,
        summary: doc.summary,
        folder: doc.parentId ? (titles.get(doc.parentId) ?? null) : null,
        updatedAt: doc.updatedAt,
      });
      if (!q) return c.json({ data: articles.map(view) });
      const hits = await docs.searchMany(HELP_CENTER_READER, [HELP_SPACE], q, {
        limit: MOST_RESULTS,
      });
      const byId = new Map(articles.map((doc) => [doc.id, doc]));
      const found = [...new Set(hits.map((hit) => hit.docId))].flatMap((id) => {
        const doc = byId.get(id);
        return doc ? [doc] : [];
      });
      return c.json({ data: found.map(view) });
    },
  );

  routes.get(
    '/publicHelp/:articleId',
    describeRoute({
      tags,
      summary: 'Read a help center article',
      operationId: 'getPublicHelpArticle',
      description: 'Public. Only articles of the help space exist here.',
      responses: {
        '200': dataResponse(Article.extend({ content: z.string() })),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'It is not open (`HELP_CENTER_CLOSED`), or there is no such article (`HELP_ARTICLE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', z.object({ articleId: z.string().min(1).max(64) })),
    async (c) => {
      await requireOpen();
      const { articleId } = c.req.valid('param');
      const doc = await knowledge()
        .docs.get(HELP_CENTER_READER, articleId)
        .catch(() => null);
      if (doc?.kind !== 'article' || doc.scope !== HELP_SPACE.scope)
        throw notFound();
      return c.json({
        data: {
          id: doc.id,
          title: doc.title,
          summary: doc.summary,
          folder: doc.breadcrumbs.at(-1)?.title ?? null,
          updatedAt: doc.updatedAt,
          content: doc.content,
        },
      });
    },
  );

  return routes;
}
