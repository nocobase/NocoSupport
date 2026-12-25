// Keeping a source's pages as help articles. A sync reads what the source lists, writes each page that changed as a new
// version of its article, archives the articles of pages it no longer lists, and leaves the rest alone. It runs as the
// administrator who last saved the source, through the Knowledge plugin, so what they may not write it does not write.

import { createHash, randomUUID } from 'node:crypto';

import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';

import { recordNotices } from '../inbox.js';
import { EXTERNAL_SPACE } from '../knowledge-spaces.js';
import {
  type Fetcher,
  FetchRefused,
  isDisallowed,
  parsePublicUrl,
  readRobots,
  type Robots,
} from './fetch.js';
import { menuOrder, pageText, type PageText, sitemapPages } from './page.js';

export const MOST_PAGES = 500;
export const SOURCE_KINDS = ['page', 'sitemap'] as const;
export const FREQUENCIES = ['daily', 'weekly'] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export type SyncOutcome = 'succeeded' | 'partial' | 'failed';

const HOUR = 60 * 60 * 1000;
const EVERY: Record<Frequency, number> = {
  daily: 24 * HOUR,
  weekly: 168 * HOUR,
};
/** How often a running sync touches its source's `updatedAt`, whatever page it is waiting on. */
export const HEARTBEAT_MS = 30 * 1000;
/**
 * A sync whose source has not been touched for this long was cut short (a restart): it is taken up again from the
 * page it reached (`resumeAbandoned`), and meanwhile reads as not running.
 */
export const ABANDONED_AFTER = 90 * 1000;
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

/** The pages a source lists, in its order, at most `MOST_PAGES`, on its own site only; a sitemap not found is looked up in robots.txt. */
async function listPages(
  fetcher: Fetcher,
  source: Row,
): Promise<{ readonly urls: string[]; readonly error: string | null }> {
  const url = str(source.url);
  if (source.kind !== 'sitemap') return { urls: [url], error: null };
  // The site the source names, and the one its sitemap's address leads to (`example.com` to `www.example.com`).
  const origins = new Set([new URL(url).origin]);
  const own = (address: string) =>
    URL.canParse(address) && origins.has(new URL(address).origin);
  const read = async (address: string) => {
    const answer = await fetcher.text(address);
    if (address === url) origins.add(new URL(answer.url).origin);
    return answer.body;
  };
  let error: string | null = null;
  let found = await sitemapPages(read, url, own).catch((failure: unknown) => {
    error = codeOf(failure);
    return [] as string[];
  });
  if (!found.length) {
    const robots = await readRobots(fetcher, new URL(url).origin);
    for (const sitemap of robots.sitemaps.filter(own)) {
      found = await sitemapPages(read, sitemap, own).catch(() => []);
      if (found.length) break;
    }
  }
  if (!found.length) return { urls: [], error: error ?? 'SITEMAP_EMPTY' };
  const prefix = str(source.pathPrefix).trim();
  const excluded = str(source.excludePaths).trim();
  const urls = found.flatMap((address) => {
    try {
      const page = parsePublicUrl(address);
      if (!inScope(page.pathname, prefix, excluded)) return [];
      return [page.href];
    } catch {
      return [];
    }
  });
  return {
    urls: [...new Set(urls)].slice(0, MOST_PAGES),
    error: urls.length
      ? null
      : prefix || excluded
        ? 'PREFIX_EMPTY'
        : 'SITEMAP_EMPTY',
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

/** Folders as a source keeps them: one per line, or apart by commas or spaces, each starting with `/`. */
export function pathsOf(value: string | null | undefined): string[] {
  return [
    ...new Set(
      (value ?? '')
        .split(/[\s,，、]+/u)
        .filter(Boolean)
        .map((path) => (path.startsWith('/') ? path : `/${path}`)),
    ),
  ];
}

/**
 * Whether a source keeps a page: under one of its prefixes (any page when it has none), and under none of the folders
 * it leaves out, each matched by whole path segments (`underPrefix`). Excluding `/` leaves nothing out.
 */
export function inScope(
  pathname: string,
  prefixes: string,
  excludes: string,
): boolean {
  const kept = pathsOf(prefixes);
  if (kept.length && !kept.some((path) => underPrefix(pathname, path)))
    return false;
  return !pathsOf(excludes).some(
    (path) => path.replace(/\/+$/, '') !== '' && underPrefix(pathname, path),
  );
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

/**
 * Takes up every sync a restart cut short, from the page it reached: each is claimed as abandoned (`claim`), so only
 * one process takes it, and runs in the background. Answers the ids taken up.
 */
export async function resumeAbandoned(
  deps: SyncDeps,
  now: Date = new Date(),
  onError?: (sourceId: string, error: unknown) => void,
): Promise<string[]> {
  const connection = deps.database.connection();
  const rows = await connection.query
    .selectFrom('supportKnowledgeSources')
    .select(['id'])
    .where('status', '=', 'syncing')
    .where('updatedAt', '<', new Date(now.getTime() - ABANDONED_AFTER))
    .execute();
  const taken: string[] = [];
  for (const { id } of rows) {
    const source = await claim(connection, str(id), now);
    if (!source) continue;
    deps.onChange?.(str(id));
    taken.push(str(id));
    void runClaimed(deps, source, now, Number(source.syncDone ?? 0)).catch(
      (error: unknown) => onError?.(str(id), error),
    );
  }
  return taken;
}

/**
 * Removes a source: its articles, whatever else its folder holds, and the folder go to the external space's archive,
 * as `reader`, then its rows are deleted. Answers false, with nothing removed, when a sync is running or it is gone.
 */
export async function removeSource(
  deps: Pick<SyncDeps, 'database' | 'knowledge'>,
  reader: { readonly userId: string },
  sourceId: string,
): Promise<boolean> {
  const root = deps.database.connection();
  // Taken as a sync takes it, so none starts while its pages go; one that is running keeps it.
  const row = await claim(root, sourceId, new Date());
  if (!row) return false;
  try {
    await removeClaimed(deps, reader, sourceId, row);
  } catch (error) {
    // Still there: it can be synced or removed again at once.
    await root.query
      .updateTable('supportKnowledgeSources')
      .set({ status: 'idle', updatedAt: new Date() })
      .where('id', '=', sourceId)
      .execute();
    throw error;
  }
  return true;
}

async function removeClaimed(
  deps: Pick<SyncDeps, 'database' | 'knowledge'>,
  reader: { readonly userId: string },
  sourceId: string,
  row: Row,
): Promise<void> {
  const root = deps.database.connection();
  const docs = deps.knowledge().docs;
  const pages = await root.query
    .selectFrom('supportKnowledgePages')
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
  await deps.database.transaction(async (connection) => {
    await connection.query
      .deleteFrom('supportKnowledgePages')
      .where('sourceId', '=', sourceId)
      .execute();
    await connection.query
      .deleteFrom('supportKnowledgeSources')
      .where('id', '=', sourceId)
      .execute();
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
  /** How many listed pages an earlier run, cut short, already read: they are not read again. */
  resumeFrom = 0,
): Promise<SyncResult> {
  const sourceId = str(source.id);
  let result: SyncResult = {
    outcome: 'failed',
    pages: Number(source.pageCount ?? 0),
    failed: 0,
    archived: 0,
    error: 'SYNC_FAILED',
  };
  // Alive while it runs, even on a slow page, so that it is never taken for one a restart cut short.
  const heartbeat = setInterval(() => {
    void owned(
      deps.database
        .connection()
        .query.updateTable('supportKnowledgeSources')
        .set({ updatedAt: new Date() }),
      sourceId,
      now,
    )
      .execute()
      .catch(() => undefined);
  }, HEARTBEAT_MS);
  heartbeat.unref?.();
  try {
    result = await run(deps, source, now, resumeFrom);
    return result;
  } finally {
    clearInterval(heartbeat);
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
  resumeFrom: number,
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
  let legacyFolder: string | null;
  try {
    ({ id: folderId, legacy: legacyFolder } = await ensureFolder(
      docs,
      reader,
      source,
    ));
  } catch {
    return failed('DOC_REFUSED', known.length);
  }
  // Taken up again where a run a restart cut short got to, if the list still reaches that far.
  const startAt = Math.min(Math.max(resumeFrom, 0), listed.urls.length);
  const listedNow = await owned(
    root.query.updateTable('supportKnowledgeSources').set({
      // Still the help space's folder while one is left to archive (`ensureFolder`).
      folderId: legacyFolder ?? folderId,
      syncTotal: listed.urls.length,
      syncDone: startAt,
      updatedAt: new Date(),
    }),
    sourceId,
    now,
  ).execute();
  if (listedNow.updatedCount !== 1) return stopped;
  deps.onChange?.(sourceId);

  const byUrl = new Map(known.map((row) => [str(row.url), row]));
  const robots = new Map<string, Robots>();
  const menus: (readonly string[])[] = [];
  for (const [index, url] of listed.urls.entries()) {
    if (index < startAt) continue;
    if (index > startAt) await sleep(deps.pauseMs ?? 1000);
    const row = byUrl.get(url);
    await syncPage(deps, {
      reader,
      onMenus: (found) => menus.push(...found),
      folderId,
      sourceId,
      url,
      row,
      robots,
      now,
    });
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

  // The folder an earlier version kept in the help space, emptied by now, goes to the archive too, and the source
  // points at its folder here from now on.
  // One still holding something (an article put there by hand) stays, and is tried again at the next sync.
  if (
    legacyFolder &&
    (await docs
      .archive(reader, legacyFolder)
      .then(() => true)
      .catch(() => false))
  ) {
    await owned(
      root.query
        .updateTable('supportKnowledgeSources')
        .set({ folderId, updatedAt: new Date() }),
      sourceId,
      now,
    ).execute();
  }

  // Where each page stands in the site's menus, for listing them in the site's order.
  const order = new Map(menuOrder(menus).map((url, index) => [url, index]));
  if (order.size)
    for (const row of await root.query
      .selectFrom('supportKnowledgePages')
      .select(['id', 'url'])
      .where('sourceId', '=', sourceId)
      .execute())
      await root.query
        .updateTable('supportKnowledgePages')
        .set({ menuOrder: order.get(str(row.url)) ?? null })
        .where('id', '=', str(row.id))
        .execute();

  const counted = await root.query
    .selectFrom('supportKnowledgePages')
    .select((eb) => [eb.fn.countAll<number>().as('count')])
    .where('sourceId', '=', sourceId)
    .where('docId', 'is not', null)
    .executeTakeFirst();
  const pages = Number(counted?.count ?? 0);
  // Counted from the pages' rows, which a run taken up again after a restart shares with the one before it.
  const failures = await root.query
    .selectFrom('supportKnowledgePages')
    .select(['error'])
    .where('sourceId', '=', sourceId)
    .where('error', 'is not', null)
    .execute();
  const errors = new Map<string, number>();
  for (const { error } of failures)
    errors.set(str(error), (errors.get(str(error)) ?? 0) + 1);
  const common =
    [...errors.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return {
    outcome:
      failures.length === 0
        ? 'succeeded'
        : failures.length >= listed.urls.length
          ? 'failed'
          : 'partial',
    pages,
    failed: failures.length,
    archived,
    error: common,
  };
}

/**
 * The source's folder in the external documents' space, made again if it was removed and out of the archive if it was
 * archived. `legacy` is the folder an earlier version kept in the help space: the source keeps pointing at it until a
 * sync finishes moving its pages, so that a sync taken up after a restart still archives it, and meanwhile the folder
 * here is found again by its title rather than made twice.
 */
async function ensureFolder(
  docs: Knowledge['docs'],
  reader: { readonly userId: string },
  source: Row,
): Promise<{ readonly id: string; readonly legacy: string | null }> {
  const title = str(source.title);
  const id = str(source.folderId);
  const current = id ? await docs.get(reader, id).catch(() => null) : null;
  const legacy =
    current?.kind === 'folder' &&
    current.scope !== EXTERNAL_SPACE.scope &&
    !current.archivedAt
      ? current.id
      : null;
  let folder =
    current?.kind === 'folder' && current.scope === EXTERNAL_SPACE.scope
      ? current
      : null;
  if (!folder && legacy) {
    const tree = await docs.tree(reader, EXTERNAL_SPACE);
    const found = tree.spaces
      .flatMap((space) => space.docs)
      .find(
        (doc) =>
          doc.kind === 'folder' && doc.parentId === null && doc.title === title,
      );
    folder = found ? await docs.get(reader, found.id) : null;
  }
  if (folder) {
    if (folder.archivedAt) await docs.restore(reader, folder.id);
    if (folder.title !== title)
      await docs.update(reader, folder.id, {
        expectedVersion: folder.version,
        title,
      });
    return { id: folder.id, legacy };
  }
  const created = await docs.create(reader, {
    ...EXTERNAL_SPACE,
    kind: 'folder',
    title,
  });
  return { id: created.id, legacy };
}

interface PageJob {
  readonly reader: { readonly userId: string };
  /** Given the site's menus as the page shows them, once it is read. */
  readonly onMenus: (menus: readonly (readonly string[])[]) => void;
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

  let page: PageText;
  try {
    const fetched = await deps.fetcher.text(url);
    page = pageText(fetched.body, fetched.url);
    job.onMenus(page.menus);
  } catch (error) {
    return fail(codeOf(error));
  }
  if (!page.markdown) return fail('PAGE_EMPTY');
  const content = articleContent(page.markdown, url);
  const title = page.title.slice(0, 255) || url.slice(0, 255);
  const contentHash = createHash('sha256').update(content).digest('hex');

  try {
    const found = row?.docId
      ? await docs.get(reader, str(row.docId)).catch(() => null)
      : null;
    // An article an earlier version kept in the help space goes to the archive there, and is written again here.
    if (found && found.scope !== EXTERNAL_SPACE.scope && !found.archivedAt)
      await docs.archive(reader, found.id);
    const existing = found?.scope === EXTERNAL_SPACE.scope ? found : null;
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
        ...EXTERNAL_SPACE,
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
