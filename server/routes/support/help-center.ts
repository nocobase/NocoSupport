import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  getClientAddress,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono } from 'hono';
import { z } from 'zod';

import type { SupportApiConfig } from '../../config/support-api.js';
import { take } from '../../support/api-limits.js';
import {
  HELP_CENTER_READER,
  HELP_SPACE,
} from '../../support/knowledge-spaces.js';
import { readSetting } from '../../support/settings.js';
import { rateLimited } from './api-limits.js';
import { SUPPORT_DOMAIN, type SupportEnv } from './shared.js';

// The help center: what the help space holds, for anyone with no account. It reads as nobody in particular, so even a
// mistake here reaches only what anyone may read, and it says nothing at all until someone turns it on.

const tags = ['Help center'];
const MOST_RESULTS = 20;

const Article = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  folder: z.string().nullable().meta({ description: 'The folder it is in.' }),
  kind: z.enum(['article', 'file']).meta({
    description:
      'An article, or an uploaded file shown by the text read out of it.',
  }),
  filename: z
    .string()
    .nullable()
    .meta({ description: 'An uploaded file’s name; null for an article.' }),
  updatedAt: z.string(),
});
const ListedArticle = Article.extend({
  folderPath: z.array(z.string()).meta({
    description:
      'The folders it is in, from the top; empty for an article in none.',
  }),
  excerpt: z.string().optional().meta({
    description:
      'With `q`: a line of its text around the searched words, as plain text.',
  }),
});

const EXCERPT = 140;

/**
 * A line of a matched section around the first of the searched words, as plain text: the Markdown's marks dropped and
 * its lines run together and addresses left out, cut at about `EXCERPT` characters, `…` where it was cut.
 */
export function excerptOf(text: string, query: string): string {
  const plain = text
    .replace(/```[\s\S]*?```/gu, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/gu, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gmu, '')
    .replace(/[*`~]/gu, '')
    .replace(/\|/gu, ' ')
    // An address left bare, and the end of a link the section began in the middle of.
    .replace(/https?:\/\/\S+/gu, ' ')
    .replace(/^\s*[^\s(]*\)/u, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  if (plain.length <= EXCERPT) return plain;
  const lower = plain.toLowerCase();
  const hits = query
    .toLowerCase()
    .split(/\s+/u)
    .filter(Boolean)
    .map((term) => lower.indexOf(term))
    .filter((at) => at >= 0);
  const first = hits.length ? Math.min(...hits) : 0;
  const start = Math.max(0, Math.min(first - 12, plain.length - EXCERPT));
  const end = Math.min(plain.length, start + EXCERPT);
  return `${start > 0 ? '…' : ''}${plain.slice(start, end).trim()}${end < plain.length ? '…' : ''}`;
}

const closed = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'HELP_CENTER_CLOSED',
    domain: SUPPORT_DOMAIN,
    message: 'The help center is not open.',
  });

/**
 * What the help center shows: articles, and uploaded files once their text is read out of them, which is what the
 * knowledge search, and so the automatic reply, answers from; a file is shown by that text, never handed out itself.
 */
const shown = (doc: {
  readonly kind: string;
  readonly file: { readonly parseStatus: string | null } | null;
}): boolean =>
  doc.kind === 'article' ||
  (doc.kind === 'file' && doc.file?.parseStatus === 'ready');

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
  limits: () => SupportApiConfig,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const requireOpen = async () => {
    const { values } = await readSetting(database.connection(), 'helpCenter');
    if (!values.enabled) throw closed();
  };

  routes.get(
    '/publicHelp',
    describeRoute({
      'x-agent-read-opt-out':
        'The public help center: for visitors, not agent credentials.',
      tags,
      summary: 'List the help center’s articles',
      operationId: 'listPublicHelpArticles',
      description:
        'Public. With `q`, the articles matching it, best first. Answers `HELP_CENTER_CLOSED` while it is not open.',
      responses: {
        '200': dataResponse(z.array(ListedArticle)),
        ...apiErrorResponses,
        '429': apiErrorResponse(
          429,
          'Too many searches from this address (`RATE_LIMITED`).',
        ),
      },
    }),
    apiValidator(
      'query',
      z.object({ q: z.string().trim().max(200).optional() }),
    ),
    async (c) => {
      await requireOpen();
      const { q } = c.req.valid('query');
      // A search costs more than reading a page, and anyone may ask: counted by the visitor's address.
      if (q) {
        const decision = await take(
          database.connection(),
          `help:${getClientAddress(c)?.slice(0, 64) ?? 'unknown'}`,
          'read',
          limits().readsPerMinute,
        );
        if (!decision.allowed)
          return rateLimited(c, 'read', decision.retryAfter);
      }
      const docs = knowledge().docs;
      const tree = await docs.tree(HELP_CENTER_READER, HELP_SPACE);
      const all = tree.spaces.flatMap((space) => space.docs);
      const byParent = new Map<string | null, (typeof all)[number][]>();
      for (const doc of all)
        byParent.set(doc.parentId, [
          ...(byParent.get(doc.parentId) ?? []),
          doc,
        ]);
      // In the order the knowledge base's tree has them, folders and articles side by side by their place
      // (`sortOrder`), each article naming the folders it is in from the top (`folderPath`).
      const folders = new Map<string, readonly string[]>();
      const ordered: (typeof all)[number][] = [];
      const walk = (parentId: string | null, path: readonly string[]): void => {
        const children = [...(byParent.get(parentId) ?? [])].sort(
          (a, b) => a.sortOrder - b.sortOrder,
        );
        for (const doc of children)
          if (shown(doc)) ordered.push(doc);
          else if (doc.kind === 'folder') {
            const named = [...path, doc.title];
            folders.set(doc.id, named);
            walk(doc.id, named);
          }
      };
      walk(null, []);
      const articles = ordered;
      const view = (doc: (typeof articles)[number]) => ({
        id: doc.id,
        title: doc.title,
        summary: doc.summary,
        folder: doc.parentId
          ? (folders.get(doc.parentId)?.at(-1) ?? null)
          : null,
        folderPath: doc.parentId ? (folders.get(doc.parentId) ?? []) : [],
        kind: doc.kind === 'file' ? ('file' as const) : ('article' as const),
        filename: doc.kind === 'file' ? (doc.file?.filename ?? null) : null,
        updatedAt: doc.updatedAt,
      });
      if (!q) return c.json({ data: articles.map(view) });
      const hits = await docs.searchMany(HELP_CENTER_READER, [HELP_SPACE], q, {
        limit: MOST_RESULTS,
      });
      const byId = new Map(articles.map((doc) => [doc.id, doc]));
      // Each article once, at its best hit, with that hit's section as its excerpt.
      const best = new Map<string, string>();
      for (const hit of hits)
        if (byId.has(hit.docId) && !best.has(hit.docId))
          best.set(hit.docId, hit.excerpt);
      const found = [...best].flatMap(([id, excerpt]) => {
        const doc = byId.get(id);
        return doc ? [{ ...view(doc), excerpt: excerptOf(excerpt, q) }] : [];
      });
      return c.json({ data: found });
    },
  );

  routes.get(
    '/publicHelp/:articleId',
    describeRoute({
      'x-agent-read-opt-out':
        'The public help center: for visitors, not agent credentials.',
      tags,
      summary: 'Read a help center article',
      operationId: 'getPublicHelpArticle',
      description:
        'Public. Only articles of the help space, and its files whose text was read, exist here; a file’s `content` is that text.',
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
      // An archived one is out of the knowledge base's tree and search, and so out of the help center too.
      if (
        !doc ||
        !shown(doc) ||
        doc.archivedAt ||
        doc.scope !== HELP_SPACE.scope
      )
        throw notFound();
      return c.json({
        data: {
          id: doc.id,
          title: doc.title,
          summary: doc.summary,
          folder: doc.breadcrumbs.at(-1)?.title ?? null,
          kind: doc.kind === 'file' ? ('file' as const) : ('article' as const),
          filename: doc.kind === 'file' ? (doc.file?.filename ?? null) : null,
          updatedAt: doc.updatedAt,
          content: doc.content,
        },
      });
    },
  );

  return routes;
}
