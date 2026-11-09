// Keeping a source's pages as help articles. A sync reads what the source lists, writes each page that changed as a new
// version of its article, archives the articles of pages it no longer lists, and leaves the rest alone. It runs as the
// administrator who last saved the source, through the Knowledge plugin, so what they may not write it does not write.

import { createHash, randomUUID } from 'node:crypto';

import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';

import { recordNotices } from '../inbox.js';
import { HELP_SPACE } from '../knowledge-spaces.js';
import {
  type Fetcher,
  FetchRefused,
  isDisallowed,
  parsePublicUrl,
  readRobots,
  type Robots,
} from './fetch.js';
import { pageText, sitemapPages } from './page.js';

export const MOST_PAGES = 500;
export const SOURCE_KINDS = ['page', 'sitemap'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];
export const FREQUENCIES = ['daily', 'weekly'] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export type SyncOutcome = 'succeeded' | 'partial' | 'failed';

const HOUR = 60 * 60 * 1000;
const EVERY: Record<Frequency, number> = {
  daily: 24 * HOUR,
  weekly: 168 * HOUR,
};
/**
 * A sync that has not moved on for this long was cut short (a restart): another may take the source. A running sync
 * touches the source's `updatedAt` as it starts, lists its pages and reads each one, and one page takes far less.
 */
export const ABANDONED_AFTER = 10 * 60 * 1000;
/** Where the settings page lists the sources, for the notice about one that failed. */
export const SOURCES_PATH = '/knowledge-sources';

export interface SyncDeps {
  readonly database: DatabaseManager;
  readonly knowledge: () => Knowledge;
  readonly fetcher: Fetcher;
  /** How long to wait between two pages of one site, so a sync never hurries it. */
  readonly pauseMs?: number;
  /** Told when a source's sync starts, reads a page, and ends, for the pages that show it. */
  readonly onChange?: (sourceId: string) => void;
}

export interface SyncResult {
  /** Stopped by `cancelSource`, or taken over: what was read stays, nothing else about the source is recorded. */
  readonly cancelled?: boolean;
  readonly outcome: SyncOutcome;
  readonly pages: number;
  readonly failed: number;
  readonly archived: number;
  readonly error: string | null;
}

type Row = Record<string, unknown>;
const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';
const dateOf = (value: unknown): Date | null =>
  value instanceof Date
    ? value
    : typeof value === 'string' || typeof value === 'number'
      ? new Date(value)
      : null;
const codeOf = (error: unknown): string =>
  error instanceof FetchRefused ? error.code : 'FETCH_FAILED';
const sleep = (ms: number) =>
  ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : undefined;

/** Whether a source's sync is running: marked so, and moved on within `ABANDONED_AFTER`. */
export function isRunning(row: Row, now: Date = new Date()): boolean {
  if (row.status !== 'syncing') return false;
  const touched = dateOf(row.updatedAt);
  return Boolean(
    touched && now.getTime() - touched.getTime() < ABANDONED_AFTER,
  );
}

/** Whether a source is due: on, not running, and its frequency passed since it last ran. */
export function isDue(row: Row, now: Date): boolean {
  if (!row.enabled) return false;
  if (isRunning(row, now)) return false;
  const last = dateOf(row.lastSyncAt);
  const every = EVERY[str(row.frequency) as Frequency] ?? EVERY.daily;
  return !last || now.getTime() - last.getTime() >= every;
}

/** The article a page becomes: its text, then the address it was read from, which the next sync writes again. */
export function articleContent(markdown: string, url: string): string {
  return `${markdown}\n\n---\n\n<${url}>`;
}

/** The first line of a page's text that is a sentence rather than a heading, list or code. */
function summaryOf(markdown: string): string {
  const line =
    markdown
      .split('\n\n')
      .find((block) => !/^(#|```|[-|>]|\d+\.)/u.test(block.trim())) ?? '';
  return line.replace(/\s+/gu, ' ').trim().slice(0, 200);
}

/**
 * Marks the source as running, unless it already is and not abandoned: of two syncs started together, one runs.
 * Answers the source's row as it was, or null.
 */
async function claim(
  connection: DatabaseConnection,
  sourceId: string,
  now: Date,
): Promise<Row | null> {
  const row = await connection.query
    .selectFrom('supportKnowledgeSources')
    .selectAll()
    .where('id', '=', sourceId)
    .executeTakeFirst();
  if (!row) return null;
  let update = connection.query
    .updateTable('supportKnowledgeSources')
    .set({
      status: 'syncing',
      syncStartedAt: now,
      updatedAt: now,
      syncTotal: null,
      syncDone: null,
    })
    .where('id', '=', sourceId)
    .where('status', '=', str(row.status));
  if (row.status === 'syncing')
    update = update.where(
      'updatedAt',
      '<',
      new Date(now.getTime() - ABANDONED_AFTER),
    );
  const result = await update.execute();
  return result.updatedCount === 1 ? row : null;
}

/** The pages a source lists, in its order, at most `MOST_PAGES`; a sitemap not found is looked up in robots.txt. */
async function listPages(
  fetcher: Fetcher,
  source: Row,
): Promise<{ readonly urls: string[]; readonly error: string | null }> {
  const url = str(source.url);
  if (source.kind !== 'sitemap') return { urls: [url], error: null };
  const read = async (address: string) => (await fetcher.text(address)).body;
  let error: string | null = null;
  let found = await sitemapPages(read, url).catch((failure: unknown) => {
    error = codeOf(failure);
    return [] as string[];
  });
  if (!found.length) {
    const robots = await readRobots(fetcher, new URL(url).origin);
    for (const sitemap of robots.sitemaps) {
      found = await sitemapPages(read, sitemap).catch(() => []);
      if (found.length) break;
    }
  }
  if (!found.length) return { urls: [], error: error ?? 'SITEMAP_EMPTY' };
  const prefix = str(source.pathPrefix).trim();
  const urls = found.flatMap((address) => {
    try {
      const page = parsePublicUrl(address);
      if (!underPrefix(page.pathname, prefix)) return [];
      return [page.href];
    } catch {
      return [];
    }
  });
  return {
    urls: [...new Set(urls)].slice(0, MOST_PAGES),
    error: urls.length ? null : prefix ? 'PREFIX_EMPTY' : 'SITEMAP_EMPTY',
  };
}

/**
 * Whether a page's path lies under a source's prefix, segment by segment: `/zh-CN/guides`, with or without its
 * trailing slash, keeps that page and those below it, never a sibling such as `/zh-CN/guides-old/`. No prefix keeps
 * every page.
 */
export function underPrefix(pathname: string, prefix: string): boolean {
  const base = prefix.trim().replace(/\/+$/, '');
  if (!base) return true;
  return pathname === base || pathname.startsWith(`${base}/`);
}

type SourceUpdate = ReturnType<
  ReturnType<DatabaseConnection['query']['updateTable']>['set']
>;

/** Narrows a write to the source while the run started at `startedAt` still holds it. */
function owned(
  update: SourceUpdate,
  sourceId: string,
  startedAt: Date,
): SourceUpdate {
  return update
    .where('id', '=', sourceId)
    .where('status', '=', 'syncing')
    .where('syncStartedAt', '=', startedAt);
}

/** The articles a source keeps now, after a sync that did not finish. */
async function recount(
  connection: DatabaseConnection,
  sourceId: string,
): Promise<void> {
  const counted = await connection.query
    .selectFrom('supportKnowledgePages')
    .select((eb) => [eb.fn.countAll<number>().as('count')])
    .where('sourceId', '=', sourceId)
    .where('docId', 'is not', null)
    .executeTakeFirst();
  await connection.query
    .updateTable('supportKnowledgeSources')
    .set({ pageCount: Number(counted?.count ?? 0) })
    .where('id', '=', sourceId)
    .execute();
}

/**
 * Stops a source's sync: the source is free at once, and the run stops before its next page. What it read stays as
 * articles; nothing is archived, and the last finished sync's outcome stays. False when no sync was running.
 */
export async function cancelSource(
  deps: SyncDeps,
  sourceId: string,
): Promise<boolean> {
  const connection = deps.database.connection();
  const result = await connection.query
    .updateTable('supportKnowledgeSources')
    .set({
      status: 'idle',
      syncStartedAt: null,
      syncTotal: null,
      syncDone: null,
      updatedAt: new Date(),
    })
    .where('id', '=', sourceId)
    .where('status', '=', 'syncing')
    .execute();
  if (result.updatedCount !== 1) return false;
  await recount(connection, sourceId);
  deps.onChange?.(sourceId);
  return true;
}

/**
 * Takes a source for a sync, unless one is running: answers its row as it was, for `runClaimed`, or null when it is
 * already running or gone.
 */
export function claimSource(
  deps: SyncDeps,
  sourceId: string,
  now: Date = new Date(),
): Promise<Row | null> {
  return claim(deps.database.connection(), sourceId, now).then((row) => {
    if (row) deps.onChange?.(sourceId);
    return row;
  });
}

/** Syncs one source now. Answers null when it is already running, or gone. */
export async function syncSource(
  deps: SyncDeps,
  sourceId: string,
  now: Date = new Date(),
): Promise<SyncResult | null> {
  const source = await claimSource(deps, sourceId, now);
  return source ? runClaimed(deps, source, now) : null;
}

/**
 * Syncs a source `claimSource` took. Whatever happens to one page is recorded on that page and the others go on; a
 * source whose list cannot be read changes nothing and fails as a whole, and its administrator hears of it once.
 */
export async function runClaimed(
  deps: SyncDeps,
  source: Row,
  now: Date,
): Promise<SyncResult> {
  const sourceId = str(source.id);
  let result: SyncResult = {
    outcome: 'failed',
    pages: Number(source.pageCount ?? 0),
    failed: 0,
    archived: 0,
    error: 'SYNC_FAILED',
  };
  try {
    result = await run(deps, source, now);
    return result;
  } finally {
    await deps.database.transaction(async (connection) => {
      // Only the run that still holds the source records how it went: one stopped, or a newer run, leaves it alone.
      const recorded = result.cancelled
        ? { updatedCount: 0 }
        : await owned(
            connection.query.updateTable('supportKnowledgeSources').set({
              status: 'idle',
              syncStartedAt: null,
              syncTotal: null,
              syncDone: null,
              lastSyncAt: now,
              lastOutcome: result.outcome,
              lastError: result.error?.slice(0, 64) ?? null,
              pageCount: result.pages,
              failedCount: result.failed,
            }),
            sourceId,
            now,
          ).execute();
      if (recorded.updatedCount !== 1) {
        await recount(connection, sourceId);
        return;
      }
      if (result.outcome === 'failed' && source.lastOutcome !== 'failed')
        await recordNotices(connection, [
          {
            key: `knowledgeSyncFailed:${sourceId}:${now.getTime()}`,
            userId: str(source.authorId),
            type: 'knowledgeSyncFailed',
            subject: null,
            data: { source: { id: sourceId, name: str(source.title) } },
            targetPath: SOURCES_PATH,
            params: {
              label: str(source.title),
              title: str(source.title),
              error: result.error ?? '',
            },
          },
        ]);
    });
    deps.onChange?.(sourceId);
  }
}

async function run(
  deps: SyncDeps,
  source: Row,
  now: Date,
): Promise<SyncResult> {
  const sourceId = str(source.id);
  const root = deps.database.connection();
  const docs = deps.knowledge().docs;
  const reader = { userId: str(source.authorId) };
  const failed = (error: string, pages: number): SyncResult => ({
    outcome: 'failed',
    pages,
    failed: 0,
    archived: 0,
    error,
  });
  const stopped: SyncResult = {
    cancelled: true,
    outcome: 'succeeded',
    pages: 0,
    failed: 0,
    archived: 0,
    error: null,
  };

  const known = await root.query
    .selectFrom('supportKnowledgePages')
    .selectAll()
    .where('sourceId', '=', sourceId)
    .execute();
  const listed = await listPages(deps.fetcher, source).catch(
    (error: unknown) => ({ urls: [] as string[], error: codeOf(error) }),
  );
  if (!listed.urls.length)
    return failed(listed.error ?? 'SITEMAP_EMPTY', known.length);

  let folderId: string;
  try {
    folderId = await ensureFolder(docs, reader, source);
  } catch {
    return failed('DOC_REFUSED', known.length);
  }
  const listedNow = await owned(
    root.query.updateTable('supportKnowledgeSources').set({
      folderId,
      syncTotal: listed.urls.length,
      syncDone: 0,
      updatedAt: new Date(),
    }),
    sourceId,
    now,
  ).execute();
  if (listedNow.updatedCount !== 1) return stopped;
  deps.onChange?.(sourceId);

  const byUrl = new Map(known.map((row) => [str(row.url), row]));
  const robots = new Map<string, Robots>();
  const errors = new Map<string, number>();
  let pageErrors = 0;
  for (const [index, url] of listed.urls.entries()) {
    if (index > 0) await sleep(deps.pauseMs ?? 1000);
    const row = byUrl.get(url);
    const error = await syncPage(deps, {
      reader,
      folderId,
      sourceId,
      url,
      row,
      robots,
      now,
    });
    if (error) {
      pageErrors += 1;
      errors.set(error, (errors.get(error) ?? 0) + 1);
    }
    const progressed = await owned(
      root.query
        .updateTable('supportKnowledgeSources')
        .set({ syncDone: index + 1, updatedAt: new Date() }),
      sourceId,
      now,
    ).execute();
    if (progressed.updatedCount !== 1) return stopped;
    deps.onChange?.(sourceId);
  }

  // Pages the source no longer lists: their articles go to the archive, where an administrator can still find them.
  const listedSet = new Set(listed.urls);
  let archived = 0;
  for (const row of known) {
    if (listedSet.has(str(row.url))) continue;
    if (row.docId) {
      const doc = await docs.get(reader, str(row.docId)).catch(() => null);
      if (doc && !doc.archivedAt)
        await docs
          .archive(reader, doc.id)
          .then(() => (archived += 1))
          .catch(() => undefined);
    }
    await root.query
      .deleteFrom('supportKnowledgePages')
      .where('id', '=', str(row.id))
      .execute();
  }

  const counted = await root.query
    .selectFrom('supportKnowledgePages')
    .select((eb) => [eb.fn.countAll<number>().as('count')])
    .where('sourceId', '=', sourceId)
    .where('docId', 'is not', null)
    .executeTakeFirst();
  const pages = Number(counted?.count ?? 0);
  const common =
    [...errors.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return {
    outcome:
      pageErrors === 0
        ? 'succeeded'
        : pageErrors === listed.urls.length
          ? 'failed'
          : 'partial',
    pages,
    failed: pageErrors,
    archived,
    error: common,
  };
}

/** The source's folder in the help space, made again if it was removed and out of the archive if it was archived. */
async function ensureFolder(
  docs: Knowledge['docs'],
  reader: { readonly userId: string },
  source: Row,
): Promise<string> {
  const title = str(source.title);
  const id = str(source.folderId);
  const current = id ? await docs.get(reader, id).catch(() => null) : null;
  if (current?.kind === 'folder' && current.scope === HELP_SPACE.scope) {
    if (current.archivedAt) await docs.restore(reader, current.id);
    if (current.title !== title)
      await docs.update(reader, current.id, {
        expectedVersion: current.version,
        title,
      });
    return current.id;
  }
  const created = await docs.create(reader, {
    ...HELP_SPACE,
    kind: 'folder',
    title,
  });
  return created.id;
}

interface PageJob {
  readonly reader: { readonly userId: string };
  readonly folderId: string;
  readonly sourceId: string;
  readonly url: string;
  readonly row: Row | undefined;
  readonly robots: Map<string, Robots>;
  readonly now: Date;
}

/** Reads one page and writes its article when it changed; answers what went wrong, or null. */
async function syncPage(deps: SyncDeps, job: PageJob): Promise<string | null> {
  const root = deps.database.connection();
  const docs = deps.knowledge().docs;
  const { reader, url, row, now } = job;
  const record = async (values: Row) => {
    if (row)
      await root.query
        .updateTable('supportKnowledgePages')
        .set({ lastSeenAt: now, ...values })
        .where('id', '=', str(row.id))
        .execute();
    else
      await root.query
        .insertInto('supportKnowledgePages')
        .values({
          id: randomUUID(),
          sourceId: job.sourceId,
          url,
          docId: null,
          title: url.slice(0, 512),
          contentHash: null,
          error: null,
          fetchedAt: null,
          createdAt: now,
          lastSeenAt: now,
          ...values,
        })
        .execute();
  };
  const fail = async (error: string) => {
    await record({ error });
    return error;
  };

  const origin = new URL(url).origin;
  let robots = job.robots.get(origin);
  if (!robots) {
    robots = await readRobots(deps.fetcher, origin);
    job.robots.set(origin, robots);
  }
  if (isDisallowed(url, robots.disallowed)) return fail('ROBOTS_DISALLOWED');

  let page: { title: string; markdown: string };
  try {
    const fetched = await deps.fetcher.text(url);
    page = pageText(fetched.body, fetched.url);
  } catch (error) {
    return fail(codeOf(error));
  }
  if (!page.markdown) return fail('PAGE_EMPTY');
  const content = articleContent(page.markdown, url);
  const title = page.title.slice(0, 255) || url.slice(0, 255);
  const contentHash = createHash('sha256').update(content).digest('hex');

  try {
    const existing = row?.docId
      ? await docs.get(reader, str(row.docId)).catch(() => null)
      : null;
    let docId: string;
    if (existing) {
      if (existing.archivedAt) await docs.restore(reader, existing.id);
      // A change made by hand in the knowledge base is replaced too: the site is what this article follows.
      if (existing.content !== content || existing.title !== title)
        await docs.update(reader, existing.id, {
          expectedVersion: existing.version,
          title,
          content,
          summary: summaryOf(page.markdown),
        });
      docId = existing.id;
    } else {
      const created = await docs.create(reader, {
        ...HELP_SPACE,
        kind: 'article',
        parentId: job.folderId,
        title,
        content,
        summary: summaryOf(page.markdown),
      });
      docId = created.id;
    }
    await record({
      docId,
      title: title.slice(0, 512),
      contentHash,
      error: null,
      fetchedAt: now,
    });
    return null;
  } catch {
    return fail('DOC_REFUSED');
  }
}

/** Syncs, one after another, every source that is due. */
export async function syncDue(
  deps: SyncDeps,
  now: Date = new Date(),
): Promise<{ readonly synced: number; readonly failed: number }> {
  const rows = await deps.database
    .connection()
    .query.selectFrom('supportKnowledgeSources')
    .selectAll()
    .where('enabled', '=', true)
    .execute();
  let synced = 0;
  let failed = 0;
  for (const row of rows.filter((candidate) => isDue(candidate, now))) {
    const result = await syncSource(deps, str(row.id), new Date());
    if (!result) continue;
    synced += 1;
    if (result.outcome === 'failed') failed += 1;
  }
  return { synced, failed };
}

/** The original address of each article a source keeps, for the articles named. */
export async function sourceUrls(
  connection: DatabaseConnection,
  docIds: readonly string[],
): Promise<Map<string, string>> {
  if (!docIds.length) return new Map();
  const rows = await connection.query
    .selectFrom('supportKnowledgePages')
    .select(['docId', 'url'])
    .where('docId', 'in', [...new Set(docIds)])
    .execute();
  return new Map(rows.map((row) => [str(row.docId), str(row.url)]));
}
