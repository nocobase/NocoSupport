import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { knowledgeSourcesRuntime } from '../../server/providers/support-knowledge-sources.js';
import {
  createFetcher,
  FetchRefused,
  readRobots,
} from '../../server/support/knowledge-sources/fetch.js';
import {
  menuOrder,
  pageText,
  sitemapPages,
} from '../../server/support/knowledge-sources/page.js';
import {
  claimSource,
  resumeAbandoned,
  runClaimed,
  inScope,
  pathsOf,
  sourceUrls,
  syncSource,
  underPrefix,
} from '../../server/support/knowledge-sources/sync.js';
import {
  EXTERNAL_SPACE,
  HELP_SPACE,
} from '../../server/support/knowledge-spaces.js';
import { createStandaloneServer } from '../../server/standalone.js';

// A small documentation site on this machine: a robots.txt that keeps one page out, a sitemap, and pages whose text
// the test changes between syncs.
const pages = new Map<string, string>();
// Its menu lists Beta before Alpha, and a page elsewhere.
const html = (title: string, body: string) =>
  `<!doctype html><html><head><title>${title} | Docs</title></head><body><nav>Menu <a href="/docs/b">Beta</a> <a href="/docs/a#top">Alpha</a> <a href="https://elsewhere.example.com/x">Elsewhere</a></nav><main><article><h1><a class="header-anchor" href="#top">#</a>${title}</h1>${body}</article></main><footer>Footer</footer></body></html>`;
let sitemap: string[] = [];
/** The pages the site was asked for, in order. */
const served: string[] = [];
let site: Server;
let origin = '';

beforeAll(async () => {
  site = createServer((request, response) => {
    const path = request.url ?? '/';
    served.push(path);
    if (path === '/robots.txt') {
      response.setHeader('content-type', 'text/plain');
      response.end(
        `User-agent: *\nDisallow: /docs/private\nSitemap: ${origin}/sitemap.xml\n`,
      );
    } else if (path === '/sitemap.xml') {
      response.setHeader('content-type', 'application/xml');
      response.end(
        `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemap
          .map((page) => `<url><loc>${origin}${page}</loc></url>`)
          .join('')}</urlset>`,
      );
    } else if (pages.has(path)) {
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end(pages.get(path));
    } else {
      response.statusCode = 404;
      response.end('Not found');
    }
  });
  await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
  knowledgeSourcesRuntime.fetcher = createFetcher({ allowPrivate: true });
  knowledgeSourcesRuntime.pauseMs = 0;
});

afterAll(async () => {
  knowledgeSourcesRuntime.fetcher = null;
  knowledgeSourcesRuntime.pauseMs = null;
  await new Promise((resolve) => site.close(resolve));
});

describe('reading a page', () => {
  it('keeps the main text as Markdown, without the site around it or a heading’s own link', () => {
    const page = pageText(
      html(
        'Install',
        '<p>Run <code>pnpm i</code> then <a href="/next">continue</a>.</p><ul><li>One</li><li>Two<ul><li>Nested</li></ul></li></ul><pre><code class="language-bash">pnpm dev\n</code></pre><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>',
      ),
      'https://docs.example.com/install',
    );
    expect(page.title).toBe('Install');
    expect(page.markdown).toBe(
      [
        '# Install',
        'Run `pnpm i` then [continue](https://docs.example.com/next).',
        '- One\n- Two\n  - Nested',
        '```bash\npnpm dev\n```',
        '| A | B |\n| --- | --- |\n| 1 | 2 |',
      ].join('\n\n'),
    );
    expect(
      pageText(
        '<html><head><title>Upgrade - Docs</title></head><body><h1>Upgrade</h1><main><p>Text.</p></main></body></html>',
        'https://docs.example.com/upgrade',
      ).title,
    ).toBe('Upgrade');
    expect(
      pageText(
        '<html><head><title>Upgrade | Docs</title></head><body><main><p>Text.</p></main></body></html>',
        'https://docs.example.com/upgrade',
      ).title,
    ).toBe('Upgrade');
    expect(page.markdown).not.toContain('Menu');
    expect(page.markdown).not.toContain('Footer');
    // A code block's toolbar (its label and copy button) is left out, its language taken from data-language, and a
    // block showing Markdown with code in it is fenced longer than what it holds.
    expect(
      pageText(
        html(
          'Guide',
          '<div class="code-block"><div class="code-toolbar" data-pagefind-ignore=""><span class="code-language">Markdown</span><button>Copy</button></div><pre data-language="markdown"><code>## Run\n```bash\npnpm dev\n```\n</code></pre></div>',
        ),
        'https://docs.example.com/guide',
      ).markdown,
    ).toBe('# Guide\n\n````markdown\n## Run\n```bash\npnpm dev\n```\n````');
  });

  it('reads the site’s menus, and merges them into one order of the site', () => {
    expect(
      pageText(html('Install', '<p>Text.</p>'), 'https://docs.example.com/x')
        .menus,
    ).toEqual([
      ['https://docs.example.com/docs/b', 'https://docs.example.com/docs/a'],
    ]);
    // As docs.nocobase.com reads: a top menu of the sections, each pointing at its first page, and on each section's
    // pages a menu that starts at the section and lists its pages; a page's own neighbours too.
    expect(
      menuOrder([
        ['/start/what', '/core/', '/studio/', '/guides/x', '/faq/y'],
        ['/studio/', '/studio/b', '/studio/a'],
        ['/studio/a', '/studio/c'],
        ['/core/', '/core/z', '/core/y'],
        ['/start/intro', '/start/what', '/start/more'],
        ['/elsewhere/one'],
      ]),
    ).toEqual([
      '/start/intro',
      '/start/what',
      '/start/more',
      '/core/',
      '/core/z',
      '/core/y',
      '/studio/',
      '/studio/b',
      '/studio/a',
      '/studio/c',
      '/guides/x',
      '/faq/y',
      '/elsewhere/one',
    ]);
  });

  it('reads a sitemap index and robots.txt', async () => {
    const bodies: Record<string, string> = {
      'https://x.test/sitemap.xml':
        '<sitemapindex><sitemap><loc>https://x.test/a.xml</loc></sitemap><sitemap><loc>https://other.test/b.xml</loc></sitemap></sitemapindex>',
      'https://x.test/a.xml':
        '<urlset><url><loc>https://x.test/one</loc></url><url><loc>https://x.test/one</loc></url><url><loc>https://other.test/two</loc></url></urlset>',
      // Another site's sitemap and page are neither read nor listed.
      'https://other.test/b.xml':
        '<urlset><url><loc>https://x.test/three</loc></url></urlset>',
    };
    expect(
      await sitemapPages(
        (url) => Promise.resolve(bodies[url] ?? ''),
        'https://x.test/sitemap.xml',
        (url) => url.startsWith('https://x.test/'),
      ),
    ).toEqual(['https://x.test/one']);
    const robots = await readRobots(
      createFetcher({ allowPrivate: true }),
      origin,
    );
    expect(robots).toEqual({
      disallowed: ['/docs/private'],
      sitemaps: [`${origin}/sitemap.xml`],
    });
  });

  it('reads a group naming no agent as nobody’s', async () => {
    const robots = await readRobots(
      {
        text: () =>
          Promise.resolve({
            body: 'User-agent:\nDisallow: /\n\nUser-agent: *\nDisallow: /private\n',
          }),
      } as unknown as Parameters<typeof readRobots>[0],
      'https://x.test',
    );
    expect(robots.disallowed).toEqual(['/private']);
  });

  it('keeps the pages under a prefix by whole path segments', () => {
    for (const prefix of ['/zh-CN/guides', '/zh-CN/guides/']) {
      expect(underPrefix('/zh-CN/guides', prefix)).toBe(true);
      expect(underPrefix('/zh-CN/guides/', prefix)).toBe(true);
      expect(underPrefix('/zh-CN/guides/start', prefix)).toBe(true);
      expect(underPrefix('/zh-CN/guides-old/start', prefix)).toBe(false);
      expect(underPrefix('/zh-CN/core/start', prefix)).toBe(false);
    }
    expect(underPrefix('/anything', '')).toBe(true);
    expect(underPrefix('/anything', '/')).toBe(true);
  });

  it('keeps the pages under any of several prefixes and none of the folders left out', () => {
    expect(pathsOf('/core/, studio/\n/core/ /faq')).toEqual([
      '/core/',
      '/studio/',
      '/faq',
    ]);
    // As docs.nocobase.com keeps its English pages: every page but the other languages'.
    for (const path of ['/core/x', '/studio/', '/'])
      expect(inScope(path, '', '/zh-CN/, /ja-JP/')).toBe(true);
    for (const path of ['/zh-CN/core/x', '/ja-JP/'])
      expect(inScope(path, '', '/zh-CN/, /ja-JP/')).toBe(false);
    expect(inScope('/studio/a', '/core/, /studio/', '')).toBe(true);
    expect(inScope('/guides/a', '/core/, /studio/', '')).toBe(false);
    expect(inScope('/core/old/a', '/core/', '/core/old')).toBe(false);
    expect(inScope('/core/a', '', '/')).toBe(true);
  });

  it('refuses this network’s own addresses', async () => {
    const refusal = (url: string) =>
      createFetcher()
        .text(url)
        .then(
          () => null,
          (error: unknown) => (error as FetchRefused).code,
        );
    expect(await refusal(`${origin}/robots.txt`)).toBe('URL_PRIVATE');
    expect(await refusal('http://localhost/')).toBe('URL_PRIVATE');
    expect(await refusal('file:///etc/passwd')).toBe('URL_INVALID');
  });
});

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type TestApp = Parameters<typeof signIn>[0];
type Session = Awaited<ReturnType<typeof signIn>>;
type Body = Record<string, any>;

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
) {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : undefined) as Body,
  };
}

async function person(
  testApp: TestApp,
  admin: Session,
  sets: string[],
): Promise<Session> {
  const username = `sources${randomUUID().slice(0, 8)}`;
  const password = 'Support-test-123!';
  const created = await send(admin, 'POST', '/users', {
    name: username,
    username,
    email: `${username}@example.test`,
    password,
    roleScopes: { app: sets },
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { username, password });
}

test('a source keeps its pages as help articles, follows their changes and archives what the site no longer lists', async ({
  app,
  testApp,
  request,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, ['support-agent']);
  const input = {
    title: 'Product docs',
    url: `${origin}/sitemap.xml`,
    kind: 'sitemap',
    pathPrefix: 'docs/',
    frequency: 'daily',
    enabled: false,
  };

  expect((await request('/knowledgeSources')).status).toBe(401);
  // A colleague reads the knowledge base, so sees its sources, but cannot change them.
  expect((await send(agent, 'GET', '/knowledgeSources')).status).toBe(200);
  expect((await send(agent, 'POST', '/knowledgeSources', input)).status).toBe(
    403,
  );
  expect(
    (
      await send(admin, 'POST', '/knowledgeSources', {
        ...input,
        url: 'ftp://example.com',
      })
    ).status,
  ).toBe(400);

  const created = await send(admin, 'POST', '/knowledgeSources', input);
  expect(created.status).toBe(200);
  const source = created.body.data as Body;
  expect(source).toMatchObject({
    excludePaths: null,
    pathPrefix: '/docs/',
    status: 'idle',
    pageCount: 0,
  });

  pages.set('/docs/a', html('Alpha', '<p>First page.</p>'));
  pages.set('/docs/b', html('Beta', '<p>Second page.</p>'));
  pages.set('/docs/private/c', html('Secret', '<p>Kept out.</p>'));
  pages.set('/blog/d', html('Blog', '<p>Not under the prefix.</p>'));
  sitemap = ['/docs/a', '/docs/b', '/docs/private/c', '/blog/d'];

  const announced: string[] = [];
  const deps = {
    database: app.container.resolve(databaseManagerToken),
    knowledge: () => app.container.resolve(knowledgeToken),
    fetcher: createFetcher({ allowPrivate: true }),
    pauseMs: 0,
    onChange: (id: string) => announced.push(id),
  };
  const first = await syncSource(deps, source.id as string);
  // Announced as it starts, once its three pages are listed, after each of them, and as it ends.
  expect(announced).toEqual(Array(6).fill(source.id));
  expect(first).toMatchObject({
    outcome: 'partial',
    pages: 2,
    failed: 1,
    error: 'ROBOTS_DISALLOWED',
  });

  const listed = await send(admin, 'GET', '/knowledgeSources');
  expect(listed.body.data[0]).toMatchObject({
    lastOutcome: 'partial',
    pageCount: 2,
    failedCount: 1,
    syncTotal: null,
    syncDone: null,
  });
  const pageList = await send(
    admin,
    'GET',
    `/knowledgeSources/${source.id}/pages`,
  );
  // In the site's menu order, Beta before Alpha; the page no menu links to after them.
  expect(
    pageList.body.data.map((page: Body) => [
      String(page.url).slice(origin.length),
      page.error,
    ]),
  ).toEqual([
    ['/docs/b', null],
    ['/docs/a', null],
    ['/docs/private/c', 'ROBOTS_DISALLOWED'],
  ]);

  const docs = app.container.resolve(knowledgeToken).docs;
  // Kept in a space of their own: agents answering customers read it, the help space does not hold it.
  const reader = { userId: 'help-center' };
  const tree = await docs.tree(reader, EXTERNAL_SPACE);
  const all = tree.spaces.flatMap((space) => space.docs);
  const folder = all.find((doc) => doc.title === 'Product docs');
  expect(folder?.kind).toBe('folder');
  const help = await docs.tree(reader, HELP_SPACE);
  expect(
    help.spaces
      .flatMap((space) => space.docs)
      .some((doc) => doc.title === 'Product docs' || doc.title === 'Beta'),
  ).toBe(false);
  expect(
    (await docs.searchMany(reader, [HELP_SPACE], 'Second page')).length,
  ).toBe(0);
  const beta = pageList.body.data.find((page: Body) =>
    String(page.url).endsWith('/docs/b'),
  ) as Body;
  const article = await docs.get(reader, beta.docId as string);
  expect(article.title).toBe('Beta');
  expect(article.parentId).toBe(folder?.id);
  expect(article.content).toBe(
    `# Beta\n\nSecond page.\n\n---\n\n<${origin}/docs/b>`,
  );
  expect(await sourceUrls(deps.database.connection(), [article.id])).toEqual(
    new Map([[article.id, `${origin}/docs/b`]]),
  );
  // A search finds a page by its title, and by its text as agents search it, with the words that matched.
  const byTitle = await send(
    agent,
    'GET',
    `/knowledgeSources/${source.id}/pages?q=beta`,
  );
  expect(byTitle.body.data.map((page: Body) => page.title)).toEqual(['Beta']);
  const byText = await send(
    agent,
    'GET',
    `/knowledgeSources/${source.id}/pages?q=Second`,
  );
  expect(byText.body.data.map((page: Body) => page.title)).toEqual(['Beta']);
  expect(byText.body.data[0].excerpt).toContain('Second');

  // What was kept of a page, for whoever reads the knowledge base.
  const kept = await send(
    agent,
    'GET',
    `/knowledgeSources/${source.id}/pages/${beta.id}`,
  );
  expect(kept.status).toBe(200);
  expect(kept.body.data).toMatchObject({ title: 'Beta', error: null });
  expect(kept.body.data.content).toContain('Second page.');
  expect(
    (
      await send(
        admin,
        'GET',
        `/knowledgeSources/${source.id}/pages/${randomUUID()}`,
      )
    ).status,
  ).toBe(404);

  // The site changes one page and drops another.
  pages.set('/docs/b', html('Beta', '<p>Second page, revised.</p>'));
  sitemap = ['/docs/b'];
  const second = await syncSource(deps, source.id as string);
  expect(second).toMatchObject({
    outcome: 'succeeded',
    pages: 1,
    archived: 1,
  });
  const revised = await docs.get(reader, article.id);
  expect(revised.version).toBe(article.version + 1);
  expect(revised.content).toContain('Second page, revised.');
  const unchanged = await syncSource(deps, source.id as string);
  expect(unchanged?.outcome).toBe('succeeded');
  expect((await docs.get(reader, article.id)).version).toBe(revised.version);

  // A site that answers nothing fails as a whole and changes nothing.
  sitemap = [];
  pages.delete('/docs/b');
  const failed = await syncSource(deps, source.id as string);
  expect(failed).toMatchObject({ outcome: 'failed', error: 'SITEMAP_EMPTY' });
  expect((await docs.get(reader, article.id)).archivedAt).toBeNull();

  // An article an earlier version kept in the help space moves out of it at the next sync: the copy there and its
  // folder go to the archive, and the page is written again in the external documents' space.
  pages.set('/docs/b', html('Beta', '<p>Second page.</p>'));
  sitemap = ['/docs/b'];
  const author = String(
    (
      await deps.database
        .connection()
        .query.selectFrom('supportKnowledgeSources')
        .select('authorId')
        .where('id', '=', source.id as string)
        .executeTakeFirst()
    )?.authorId,
  );
  const writer = { userId: author };
  const oldFolder = await docs.create(writer, {
    ...HELP_SPACE,
    kind: 'folder',
    title: 'Product docs',
  });
  const oldArticle = await docs.create(writer, {
    ...HELP_SPACE,
    kind: 'article',
    parentId: oldFolder.id,
    title: 'Beta',
    content: 'Kept in the help space.',
  });
  const betaRow = (
    await send(admin, 'GET', `/knowledgeSources/${source.id}/pages`)
  ).body.data.find((page: Body) =>
    String(page.url).endsWith('/docs/b'),
  ) as Body;
  await deps.database
    .connection()
    .query.updateTable('supportKnowledgePages')
    .set({ docId: oldArticle.id })
    .where('id', '=', betaRow.id as string)
    .execute();
  await deps.database
    .connection()
    .query.updateTable('supportKnowledgeSources')
    .set({ folderId: oldFolder.id })
    .where('id', '=', source.id as string)
    .execute();
  // A move cut short keeps the source on the old folder, so the next run still archives it, and finds its folder in
  // the external space again rather than making a second.
  const folderOf = async () =>
    (
      await deps.database
        .connection()
        .query.selectFrom('supportKnowledgeSources')
        .select('folderId')
        .where('id', '=', source.id as string)
        .executeTakeFirst()
    )?.folderId;
  const cutAt = new Date();
  const cut = await claimSource(deps, source.id as string, cutAt);
  await send(admin, 'POST', `/knowledgeSources/${source.id}/cancel`);
  expect((await runClaimed(deps, cut!, cutAt)).cancelled).toBe(true);
  expect(await folderOf()).toBe(oldFolder.id);
  expect((await syncSource(deps, source.id as string))?.outcome).toBe(
    'succeeded',
  );
  expect(await folderOf()).not.toBe(oldFolder.id);
  expect(
    (await docs.tree(writer, EXTERNAL_SPACE)).spaces
      .flatMap((space) => space.docs)
      .filter((doc) => doc.kind === 'folder' && doc.title === 'Product docs'),
  ).toHaveLength(1);
  expect((await docs.get(writer, oldArticle.id)).archivedAt).not.toBeNull();
  expect((await docs.get(writer, oldFolder.id)).archivedAt).not.toBeNull();
  const moved = (
    await send(admin, 'GET', `/knowledgeSources/${source.id}/pages`)
  ).body.data.find((page: Body) =>
    String(page.url).endsWith('/docs/b'),
  ) as Body;
  expect((await docs.get(writer, moved.docId as string)).scope).toBe(
    EXTERNAL_SPACE.scope,
  );

  // A sync a restart cut short is taken up from the page it reached once its heartbeat stopped; one still beating is
  // left to the process running it.
  pages.set('/docs/a', html('Alpha', '<p>First page.</p>'));
  sitemap = ['/docs/a', '/docs/b'];
  const cutShort = async (touched: Date) =>
    deps.database
      .connection()
      .query.updateTable('supportKnowledgeSources')
      .set({
        status: 'syncing',
        syncStartedAt: touched,
        syncTotal: 2,
        syncDone: 1,
        updatedAt: touched,
      })
      .where('id', '=', source.id as string)
      .execute();
  await cutShort(new Date());
  expect(await resumeAbandoned(deps)).toEqual([]);
  await cutShort(new Date(Date.now() - 5 * 60 * 1000));
  served.length = 0;
  expect(await resumeAbandoned(deps)).toEqual([source.id]);
  for (let i = 0; i < 50; i += 1) {
    const row = await deps.database
      .connection()
      .query.selectFrom('supportKnowledgeSources')
      .select('status')
      .where('id', '=', source.id as string)
      .executeTakeFirst();
    if (row?.status === 'idle') break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  expect(served).toContain('/docs/b');
  expect(served).not.toContain('/docs/a');
  expect(
    (await send(admin, 'GET', '/knowledgeSources')).body.data[0],
  ).toMatchObject({ status: 'idle', lastOutcome: 'succeeded', syncDone: null });

  // Stopping a sync frees the source at once; the run stops before its next page and records nothing about it.
  const claimedAt = new Date();
  const claimed = await claimSource(deps, source.id as string, claimedAt);
  expect(claimed).not.toBeNull();
  expect(
    (await send(agent, 'POST', `/knowledgeSources/${source.id}/cancel`)).status,
  ).toBe(403);
  const cancelled = await send(
    admin,
    'POST',
    `/knowledgeSources/${source.id}/cancel`,
  );
  expect(cancelled.status).toBe(200);
  expect(cancelled.body.data).toMatchObject({
    status: 'idle',
    syncTotal: null,
    lastOutcome: 'succeeded',
  });
  const stoppedRun = await runClaimed(deps, claimed!, claimedAt);
  expect(stoppedRun.cancelled).toBe(true);
  expect(
    (await send(admin, 'GET', '/knowledgeSources')).body.data[0],
  ).toMatchObject({ status: 'idle', lastOutcome: 'succeeded' });

  // Sync now answers at once and refuses a second start while one runs.
  expect(
    (await send(agent, 'POST', `/knowledgeSources/${source.id}/sync`)).status,
  ).toBe(403);
  const started = await send(
    admin,
    'POST',
    `/knowledgeSources/${source.id}/sync`,
  );
  expect(started.status).toBe(200);
  expect(started.body.data.status).toBe('syncing');
  for (let i = 0; i < 50; i += 1) {
    const row = await deps.database
      .connection()
      .query.selectFrom('supportKnowledgeSources')
      .select('status')
      .where('id', '=', source.id as string)
      .executeTakeFirst();
    if (row?.status === 'idle') break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  // One being synced is kept whole: its pages would come back under a source that is gone.
  const mark = (status: string) =>
    deps.database
      .connection()
      .query.updateTable('supportKnowledgeSources')
      .set({ status, updatedAt: new Date() })
      .where('id', '=', source.id as string)
      .execute();
  await mark('syncing');
  expect(
    (await send(admin, 'DELETE', `/knowledgeSources/${source.id}`)).status,
  ).toBe(409);
  expect(
    (await send(admin, 'GET', '/knowledgeSources')).body.data,
  ).toHaveLength(1);
  await mark('idle');

  const removed = await send(admin, 'DELETE', `/knowledgeSources/${source.id}`);
  expect(removed.status).toBe(204);
  expect(
    (await docs.get(reader, article.id).catch(() => null))?.archivedAt ??
      'gone',
  ).toBeTruthy();
  expect((await send(admin, 'GET', '/knowledgeSources')).body.data).toEqual([]);
});
