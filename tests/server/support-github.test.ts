import { createHmac, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import type { Application } from '@nocobase/app-server/application';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, beforeEach, expect } from 'vitest';

import { connectionsToken } from '@nocobase/app-plugin-connections/server';
import { parseGithubRef } from '@nocobase/app-plugin-github/server';
import { issueTrackingToken } from '@nocobase/app-plugin-issue-tracking/server';

import { supportGithubToken } from '../../server/providers/support-github.js';
import { githubWebhookRoutes } from '../../server/routes/support/github.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

// GitHub is played by a local server, so the gateway's real requests are what is tested.
const GOOD_TOKEN = 'github_pat_good';
const PORT = 51000 + Math.floor(Math.random() * 9000);
const WEB = 'https://github.test';

interface Issue {
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  html_url: string;
  updated_at: string;
  repository_url: string;
  pull_request?: Record<string, unknown>;
}

const REPOS: Record<string, { full_name: string; has_issues: boolean }> = {
  'noco/app': { full_name: 'noco/app', has_issues: true },
  'noco/docs': { full_name: 'Noco/Docs', has_issues: true },
  'noco/wiki': { full_name: 'noco/wiki', has_issues: false },
};

let github: Server;
const issues = new Map<string, Issue>();
/** Each issue's conversation comments, keyed `owner/repo#n` in lower case. */
const comments = new Map<string, Record<string, unknown>[]>();
const created: Record<string, unknown>[] = [];
let answer: number | null = null;
let clock = Date.parse('2026-11-01T00:00:00Z');
const tick = () => new Date((clock += 60_000)).toISOString();

function issue(repo: string, number: number, values: Partial<Issue> = {}) {
  const value: Issue = {
    number,
    title: `Issue ${number}`,
    body: `Body ${number}`,
    state: 'open',
    html_url: `${WEB}/${repo}/issues/${number}`,
    updated_at: tick(),
    repository_url: `http://127.0.0.1:${PORT}/repos/${repo}`,
    ...values,
  };
  // GitHub's names are not case sensitive.
  issues.set(`${repo}#${number}`.toLowerCase(), value);
  return value;
}

beforeAll(async () => {
  github = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const send = (status: number, value?: unknown) => {
        response.statusCode = status;
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(value ?? {}));
      };
      if (request.headers.authorization !== `Bearer ${GOOD_TOKEN}`) {
        send(401);
        return;
      }
      if (answer !== null) {
        send(answer);
        return;
      }
      const url = request.url ?? '';
      if (url === '/user') {
        send(200, { login: 'noco-bot' });
        return;
      }
      if (url.startsWith('/user/repos?')) {
        send(
          200,
          Object.values(REPOS).map((repo) => ({
            ...repo,
            private: repo.full_name === 'noco/app',
          })),
        );
        return;
      }
      // The repositories GitHub has, found whatever the case, answered as GitHub spells them.
      const repo = /^\/repos\/([^/]+\/[^/]+)$/u.exec(url);
      if (repo) {
        const found = REPOS[repo[1]!.toLowerCase()];
        if (found) send(200, found);
        else send(404);
        return;
      }
      // Who an issue in a repository can be assigned to: GitHub lists logins.
      if (/^\/repos\/[^/]+\/[^/]+\/assignees\?/u.test(url)) {
        send(200, [{ login: 'octo-dev' }, { login: 'noco-bot' }]);
        return;
      }
      const list = /^\/repos\/([^/]+\/[^/]+)\/issues$/u.exec(url);
      if (list && request.method === 'POST') {
        const body = JSON.parse(raw) as { title: string; body: string };
        created.push(body);
        send(
          201,
          issue(list[1]!, 500 + created.length, {
            title: body.title,
            body: body.body || null,
          }),
        );
        return;
      }
      const thread =
        /^\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)\/comments\?(.*)$/u.exec(url);
      if (thread) {
        const since = new URLSearchParams(thread[3]!).get('since');
        send(
          200,
          (
            comments.get(`${thread[1]!}#${thread[2]!}`.toLowerCase()) ?? []
          ).filter((comment) => !since || String(comment.updated_at) >= since),
        );
        return;
      }
      const one = /^\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)$/u.exec(url);
      const found = one
        ? issues.get(`${one[1]!}#${one[2]!}`.toLowerCase())
        : undefined;
      if (found) send(200, found);
      else send(404);
    });
  });
  await new Promise<void>((resolve) => {
    github.listen(PORT, '127.0.0.1', resolve);
  });
});
afterAll(async () => {
  github.closeAllConnections();
  await new Promise((resolve) => github.close(resolve));
});
beforeEach(() => {
  answer = null;
});

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    secrets: {
      keys: [
        {
          version: 1,
          key: 'c9f1a7e24b6d08f35e12ab7c4d9036e1f8a2c5b7d3e60f19a4c8b2e7d1f05a36',
        },
      ],
    },
    supportFeishu: { longConnection: false },
    slack: { socketMode: false },
    github: { apiUrl: `http://127.0.0.1:${PORT}`, webUrl: WEB },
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
  operationKey = `${Date.now()}.${randomUUID()}`,
): Promise<{ status: number; body: Body; headers: Headers }> {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': operationKey,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : undefined) as Body,
    headers: response.headers,
  };
}

async function person(
  testApp: TestApp,
  admin: Session,
  username: string,
  sets: string[],
): Promise<Session> {
  const credentials = {
    name: username,
    username,
    email: `${username}@example.test`,
    password: 'Support-test-123!',
  };
  const made = await send(admin, 'POST', '/users', {
    ...credentials,
    roleScopes: { app: sets },
  });
  expect(made.status).toBe(201);
  return signIn(testApp, { username, password: credentials.password });
}

let worlds = 0;

async function world(testApp: TestApp) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `ghlead${n}`, [
    'support-supervisor',
  ]);
  const agent = await person(testApp, admin, `ghagent${n}`, ['support-agent']);
  const saved = await send(lead, 'PUT', '/supportGithub', {
    token: GOOD_TOKEN,
    enabled: true,
  });
  expect(saved.status).toBe(200);
  const task = async (title = 'Fix the export'): Promise<Body> => {
    const made = await send(lead, 'POST', '/tasks', {
      title,
      description: 'What we know so far',
      ownerId: lead.user.id,
      dueAt: null,
    });
    expect(made.status).toBe(201);
    return made.body.data as Body;
  };
  // A task follows an issue only from its creation.
  const follow = async (externalUrl: string): Promise<Body> => {
    const made = await send(lead, 'POST', '/tasks', {
      ownerId: lead.user.id,
      dueAt: null,
      externalUrl,
    });
    expect(made.status).toBe(201);
    return made.body.data as Body;
  };
  return { admin, lead, agent, task, follow, repo: `noco/app${n}` };
}

const appService = (app: { container: any }) =>
  app.container.resolve(supportGithubToken);

/**
 * One pass of the schedule over support's GitHub connection, with every linked task due for it and the connection's
 * backoff from an earlier failure set aside.
 */
async function reconcile(app: { container: any }): Promise<void> {
  const root = app.container.resolve(databaseManagerToken).connection();
  const id = appService(app).connectionId as string;
  await root.query
    .updateTable('issueLinks')
    .set({ syncedAt: new Date(Date.now() - 60 * 60_000) })
    .where('connectionId', '=', id)
    .execute();
  await root.query
    .updateTable('connections')
    .set({ pausedUntil: null })
    .where('id', '=', id)
    .execute();
  await app.container.resolve(issueTrackingToken).sync(id);
}

/** The webhook's secret, as GitHub was given it. */
const webhookSecret = async (app: { container: any }): Promise<string> =>
  String((await appService(app).open())?.secrets.webhookSecret);

async function webhook(
  app: unknown,
  secret: string,
  event: string,
  payload: unknown,
  signature?: string,
) {
  const body = JSON.stringify(payload);
  const routes = await githubWebhookRoutes.createRouter(
    app as unknown as Application,
  );
  const response = await routes.request('/webhooks/github', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-github-event': event,
      'x-github-delivery': randomUUID(),
      'x-hub-signature-256':
        signature ??
        `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`,
    },
    body,
  });
  // What the connection's inbox keeps is handled at once, as its job would within seconds.
  await (
    (app as { container: any }).container.resolve(connectionsToken) as {
      drain(): Promise<unknown>;
    }
  ).drain();
  return response;
}

test('reads a pasted link or owner/repo#12, and only from GitHub', () => {
  expect(parseGithubRef('https://github.com/a/b/issues/12')).toEqual({
    repo: 'a/b',
    number: 12,
  });
  expect(parseGithubRef('https://github.com/a/b/pull/3/files')).toEqual({
    repo: 'a/b',
    number: 3,
  });
  expect(parseGithubRef('a/b#7')).toEqual({ repo: 'a/b', number: 7 });
  expect(parseGithubRef('https://evil.test/a/b/issues/12')).toBeNull();
  expect(parseGithubRef('https://github.com/a/b/issues/x')).toBeNull();
  expect(parseGithubRef('../../user#1')).toBeNull();
});

test('a new issue is offered the repositories the token reaches that take issues', async ({
  testApp,
}) => {
  const { lead, agent } = await world(testApp);
  const listed = await send(agent, 'GET', '/taskGithubRepositories');
  expect(listed.status).toBe(200);
  expect(listed.body.data).toEqual([
    { fullName: 'noco/app', private: true },
    { fullName: 'Noco/Docs', private: false },
  ]);
  await send(lead, 'PUT', '/supportGithub', {
    enabled: false,
  });
  expect(
    (await send(agent, 'GET', '/taskGithubRepositories')).body.data,
  ).toEqual([]);
});

test('settings list the repositories of a token typed before it is saved, or of the saved one', async ({
  testApp,
}) => {
  const { lead, agent } = await world(testApp);
  const repos = [
    { fullName: 'noco/app', private: true },
    { fullName: 'Noco/Docs', private: false },
  ];
  const list = (json: object) =>
    send(lead, 'POST', '/supportGithub/repositories', json);
  expect((await list({ token: GOOD_TOKEN })).body.data).toEqual(repos);
  expect((await list({})).body.data).toEqual(repos);
  // A token GitHub refuses offers nothing; saving it is where that is said.
  const refused = await list({ token: 'github_pat_bad' });
  expect(refused.status).toBe(200);
  expect(refused.body.data).toEqual([]);
  expect(
    (
      await send(agent, 'POST', '/supportGithub/repositories', {
        token: GOOD_TOKEN,
      })
    ).status,
  ).toBe(403);
  await send(lead, 'DELETE', '/supportGithub');
  expect((await list({})).body.data).toEqual([]);
});

test('every route is declared', async ({ app }) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
});

test('settings: checks the token, never answers it, and only supervisors reach it', async ({
  app,
  testApp,
}) => {
  const { lead, agent } = await world(testApp);
  const refused = await send(lead, 'PUT', '/supportGithub', {
    token: 'github_pat_bad',
    enabled: true,
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('GITHUB_CREDENTIALS_REFUSED');

  const read = await send(lead, 'GET', '/supportGithub');
  expect(read.status).toBe(200);
  expect(read.body.data).toMatchObject({
    configured: true,
    enabled: true,
    login: 'noco-bot',
  });
  expect(JSON.stringify(read.body)).not.toContain(GOOD_TOKEN);
  const row = await app.container
    .resolve(databaseManagerToken)
    .connection()
    .query.selectFrom('connections')
    .select('secrets')
    .where('id', '=', appService(app).connectionId)
    .executeTakeFirstOrThrow();
  expect(String(row.secrets)).not.toContain(GOOD_TOKEN);

  const setup = await send(lead, 'GET', '/supportGithub/webhookSetup');
  // The answer holds the secret: no browser or shared cache keeps it.
  expect(setup.headers.get('cache-control')).toBe('private, no-store');
  // And, like every response, it is never sniffed nor framed by another site.
  expect(setup.headers.get('x-content-type-options')).toBe('nosniff');
  expect(setup.headers.get('x-frame-options')).toBe('SAMEORIGIN');
  expect(setup.body.data.path).toContain('/webhooks/github');
  expect(setup.body.data.secret).toHaveLength(64);

  expect((await send(agent, 'GET', '/supportGithub')).status).toBe(403);
  expect(
    (
      await send(agent, 'PUT', '/supportGithub', {
        token: GOOD_TOKEN,
        enabled: true,
      })
    ).status,
  ).toBe(403);
});

test('a task of ours never becomes an issue; one that follows an issue reads it, and can stop following it', async ({
  testApp,
}) => {
  const { lead, task, follow, repo } = await world(testApp);
  const open = issue(repo, 12);

  // There is no way to turn a task of ours into an issue, by a link or by opening one.
  const ours = await task('Our title');
  expect(ours).not.toHaveProperty('linkable');
  expect(
    (
      await send(lead, 'POST', `/tasks/${ours.id}/externalLink`, {
        url: open.html_url,
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await send(lead, 'POST', `/tasks/${ours.id}/externalIssue`, {
        repo,
      })
    ).status,
  ).toBe(404);
  const still = await send(lead, 'GET', `/tasks/${ours.id}`);
  expect(still.body.data).toMatchObject({ title: 'Our title', external: null });

  const mine = await follow(open.html_url);
  expect(mine).toMatchObject({
    title: open.title,
    description: open.body,
    available: [],
    external: {
      platform: 'github',
      key: `${repo}#12`,
      url: open.html_url,
      syncStatus: 'synced',
    },
  });

  // Its title, description and status are the issue's; its owner and due time stay ours.
  const version = mine.version as number;
  const renamed = await send(lead, 'PATCH', `/tasks/${mine.id}`, {
    version,
    title: 'Ours again',
  });
  expect(renamed.status).toBe(400);
  expect(renamed.body.error.reason).toBe('TASK_EXTERNAL_READ_ONLY');
  const due = await send(lead, 'PATCH', `/tasks/${mine.id}`, {
    version,
    dueAt: '2030-01-01T00:00:00.000Z',
  });
  expect(due.status).toBe(200);
  const fired = await send(lead, 'POST', `/lifecycles/tasks/${mine.id}/fire`, {
    transition: 'complete',
    input: {},
    requestId: randomUUID(),
  });
  expect(fired.status).toBe(400);
  expect(fired.body.error.reason).toBe('TASK_EXTERNAL_READ_ONLY');

  // In the list too.
  const listed = await send(
    lead,
    'GET',
    `/tasks?view=all&q=${encodeURIComponent(open.title)}`,
  );
  expect(listed.body.data[0].external.key).toBe(`${repo}#12`);

  const dropped = await send(lead, 'DELETE', `/tasks/${mine.id}/externalLink`);
  expect(dropped.status).toBe(200);
  expect(dropped.body.data.external).toBeNull();
  expect(dropped.body.data.title).toBe(open.title);
  expect(dropped.body.data.available.length).toBeGreaterThan(0);
  expect(
    (
      await send(lead, 'PATCH', `/tasks/${mine.id}`, {
        version: dropped.body.data.version,
        title: 'Ours again',
      })
    ).status,
  ).toBe(200);
});

test('a pull request shows as GitHub writes it and is named as one, while the key matches in lower case', async ({
  testApp,
}) => {
  const { lead, follow, repo } = await world(testApp);
  // GitHub answers in its own spelling of the owner and the repository, whatever was pasted.
  const [owner, name] = repo.split('/');
  const spelled = `${owner.toUpperCase()}/${name}`;
  const pull = issue(repo, 21, {
    html_url: `${WEB}/${spelled}/pull/21`,
    pull_request: { url: `${WEB}/${spelled}/pull/21` },
  });
  const mine = await follow(`${repo}#21`);
  expect(mine.external).toMatchObject({
    key: `${spelled}#21`,
    kind: 'pull',
    url: pull.html_url,
  });
  const entries = await send(lead, 'GET', `/tasks/${mine.id}/entries`);
  const linkedEntry = entries.body.data.find(
    (e: Body) => e.action === 'externalLinked',
  );
  expect(linkedEntry.changes).toEqual(
    expect.arrayContaining([
      { field: 'externalPlatform', from: null, to: 'github' },
      { field: 'externalKey', from: null, to: `${spelled}#21` },
      { field: 'externalUrl', from: null, to: pull.html_url },
    ]),
  );

  // The same pull request in another spelling is still the one already followed.
  const again = await send(lead, 'POST', '/tasks', {
    ownerId: lead.user.id,
    dueAt: null,
    externalUrl: `${repo.toUpperCase()}#21`,
  });
  expect(again.status).toBe(400);
  expect(again.body.error.reason).toBe('EXTERNAL_ALREADY_LINKED');

  const unlinked = await send(lead, 'DELETE', `/tasks/${mine.id}/externalLink`);
  expect(unlinked.status).toBe(200);
  const after = await send(lead, 'GET', `/tasks/${mine.id}/entries`);
  const unlinkedEntry = after.body.data.find(
    (e: Body) => e.action === 'externalUnlinked',
  );
  // Which platform it was on, so the history names it after the task stops following it.
  expect(unlinkedEntry.changes).toEqual([
    { field: 'externalPlatform', from: 'github', to: null },
    { field: 'externalKey', from: `${spelled}#21`, to: null },
    { field: 'externalUrl', from: pull.html_url, to: null },
  ]);
});

async function ticketCustomer(lead: Session, repo: string) {
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `Acme ${repo}`,
      ownerId: lead.user.id,
    })
  ).body.data as Body;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: 'Han',
      companyId: company.id,
    })
  ).body.data as Body;
  return { companyId: company.id, contactId: contact.id };
}

test('a merged ticket prevents task creation before any GitHub issue is opened', async ({
  app,
  testApp,
}) => {
  const { lead, repo } = await world(testApp);
  const customer = await ticketCustomer(lead, repo);
  const makeTicket = async (title: string) => {
    const result = await send(lead, 'POST', '/tickets', {
      ...customer,
      title,
      ownerId: lead.user.id,
    });
    expect(result.status).toBe(201);
    return result.body.data.id as string;
  };
  const sourceId = await makeTicket('Duplicate report');
  const targetId = await makeTicket('Original report');
  const merge = await send(lead, 'POST', `/tickets/${sourceId}/merge`, {
    targetId,
  });
  expect(merge.status).toBe(200);

  const database = app.container.resolve(databaseManagerToken);
  const tasks = database.repository('tasks');
  const links = database.repository('ticketTaskLinks');
  const taskCount = await tasks.count();
  const linkCount = await links.count();
  const before = created.length;
  const input = { title: 'Investigate the report', ownerId: lead.user.id };
  for (const options of [
    { ticketIds: [sourceId] },
    { ticketIds: [sourceId], externalRepo: repo },
    { ticketIds: [targetId, sourceId], externalRepo: repo },
  ]) {
    const result = await send(lead, 'POST', '/tasks', {
      ...input,
      ...options,
    });
    expect(result).toMatchObject({
      status: 400,
      body: { error: { reason: 'TICKET_MERGED' } },
    });
    expect(created).toHaveLength(before);
    expect(await tasks.count()).toBe(taskCount);
    expect(await links.count()).toBe(linkCount);
  }
  const made = await send(lead, 'POST', '/tasks', {
    ...input,
    ticketIds: [targetId],
    externalRepo: repo,
  });
  expect(made.status).toBe(201);
  expect(created).toHaveLength(before + 1);
  expect(made.body.data.tickets).toMatchObject([{ id: targetId }]);
});

test('a new issue opened as a task is created goes without our attachment links', async ({
  testApp,
}) => {
  const { lead, repo } = await world(testApp);
  const before = created.length;
  const made = await send(lead, 'POST', '/tasks', {
    title: 'New for GitHub',
    description: 'Look at ![shot.png](attachment://abc) please',
    ownerId: lead.user.id,
    dueAt: null,
    externalRepo: repo,
  });
  expect(made.status).toBe(201);
  expect(created[before]).toEqual({
    title: 'New for GitHub',
    body: 'Look at shot.png please',
  });
  expect(made.body.data.external.key).toContain(`${repo}#`);
});

test('a new issue can be assigned to someone the repository lists, by their login', async ({
  testApp,
}) => {
  const { lead, repo } = await world(testApp);
  const listed = await send(
    lead,
    'GET',
    `/taskExternalAssignees?platform=github&repo=${repo}`,
  );
  expect(listed.status).toBe(200);
  expect(listed.body.data).toEqual([
    { id: 'octo-dev', name: 'octo-dev' },
    { id: 'noco-bot', name: 'noco-bot' },
  ]);
  const made = await send(lead, 'POST', '/tasks', {
    title: 'Assigned on GitHub',
    ownerId: lead.user.id,
    dueAt: null,
    externalRepo: repo,
    externalAssignee: 'octo-dev',
  });
  expect(made.status).toBe(201);
  expect(created.at(-1)).toMatchObject({ assignees: ['octo-dev'] });
});

test('the schedule follows the issue: title, closing with the tickets told, reopening, nothing older', async ({
  app,
  testApp,
}) => {
  const { lead, follow, repo } = await world(testApp);
  issue(repo, 20);
  const mine = await follow(`${repo}#20`);
  const read = async () =>
    (await send(lead, 'GET', `/tasks/${mine.id}`)).body.data as Body;

  issue(repo, 20, { title: 'Renamed there', state: 'closed', body: null });
  await reconcile(app);
  let now = await read();
  expect(now).toMatchObject({
    title: 'Renamed there',
    description: null,
    status: 'done',
  });
  const entries = (await send(lead, 'GET', `/tasks/${mine.id}/entries`)).body
    .data as Body[];
  const update = entries.find((e) => e.action === 'externalUpdated');
  expect(update?.actorType).toBe('system');
  const status = entries.find((e) => e.action === 'statusChanged');
  expect(status?.actorType).toBe('system');

  issue(repo, 20, { title: 'Renamed there', state: 'open', body: null });
  await reconcile(app);
  now = await read();
  expect(now.status).toBe('todo');

  // An answer older than the one it has changes nothing.
  issue(repo, 20, {
    title: 'Stale',
    updated_at: '2020-01-01T00:00:00.000Z',
  });
  await reconcile(app);
  expect((await read()).title).toBe('Renamed there');
});

test('comments written on the issue after the task follows it become internal notes on its open tickets', async ({
  app,
  testApp,
}) => {
  const { lead, repo } = await world(testApp);
  const key = `${repo}#31`.toLowerCase();
  const followed = issue(repo, 31);
  const comment = (id: number, body: string, at: string, bot = false) => ({
    id,
    user: { login: bot ? 'ci[bot]' : 'octo-dev', type: bot ? 'Bot' : 'User' },
    body,
    html_url: `${WEB}/${repo}/issues/31#issuecomment-${id}`,
    created_at: at,
    updated_at: at,
  });
  comments.set(key, [comment(1, 'Said before', '2020-01-01T00:00:00Z')]);
  const customer = await ticketCustomer(lead, repo);
  const ticket = (
    await send(lead, 'POST', '/tickets', {
      title: 'Export fails',
      ...customer,
      ownerId: lead.user.id,
    })
  ).body.data as Body;
  const made = await send(lead, 'POST', '/tasks', {
    ownerId: lead.user.id,
    dueAt: null,
    externalUrl: `${repo}#31`,
    ticketIds: [ticket.id],
  });
  expect(made.status).toBe(201);
  const notes = async () =>
    (
      (await send(lead, 'GET', `/tickets/${ticket.id}/entries`)).body
        .data as Body[]
    ).filter((entry) => entry.action === 'issueComment');

  const soon = new Date(Date.now() + 1000).toISOString();
  comments
    .get(key)!
    .push(
      comment(2, 'Fixed in the next release.', soon),
      comment(3, 'Checks passed.', soon, true),
    );
  await reconcile(app);
  // What was said before the task followed the issue, and a bot's report, are not news to the ticket.
  let found = await notes();
  expect(found).toHaveLength(1);
  expect(found[0]).toMatchObject({
    type: 'note',
    actorType: 'system',
    content: 'Fixed in the next release.',
    customerVisible: false,
  });
  expect(found[0]!.changes[0].to).toMatchObject({
    platform: 'github',
    url: `${WEB}/${repo}/issues/31#issuecomment-2`,
    author: 'octo-dev',
  });
  // Read again, it is told once.
  await reconcile(app);
  expect(await notes()).toHaveLength(1);

  // The webhook brings a comment at once.
  const response = await webhook(
    app,
    await webhookSecret(app),
    'issue_comment',
    {
      action: 'created',
      repository: { full_name: repo },
      issue: { ...followed, updated_at: tick() },
      comment: comment(
        4,
        'Released in 1.2.',
        new Date(Date.now() + 2000).toISOString(),
      ),
    },
  );
  expect(response.status).toBe(200);
  found = await notes();
  expect(found.map((entry) => entry.content)).toEqual([
    'Fixed in the next release.',
    'Released in 1.2.',
  ]);

  // The task lists every comment it has read, those from before it followed the issue too, oldest first; no bot's.
  const task = made.body.data as Body;
  const listed = await send(lead, 'GET', `/tasks/${task.id}/externalComments`);
  expect(listed.status).toBe(200);
  expect(
    (listed.body.data as Body[]).map((comment) => [
      comment.author,
      comment.body,
    ]),
  ).toEqual([
    ['octo-dev', 'Said before'],
    ['octo-dev', 'Fixed in the next release.'],
    ['octo-dev', 'Released in 1.2.'],
  ]);
  // A task of ours has none.
  const own = await send(lead, 'POST', '/tasks', {
    title: 'Ours',
    ownerId: lead.user.id,
    dueAt: null,
  });
  expect(
    (await send(lead, 'GET', `/tasks/${own.body.data.id}/externalComments`))
      .body.data,
  ).toEqual([]);
});

test('a task losing its issue says so and tells the owner once; the connection failing does neither', async ({
  app,
  testApp,
}) => {
  const { lead, follow, repo } = await world(testApp);
  issue(repo, 30);
  const mine = await follow(`${repo}#30`);
  const read = async () =>
    (await send(lead, 'GET', `/tasks/${mine.id}`)).body.data as Body;

  // GitHub being away is the connection's trouble, not the task's.
  answer = 502;
  await reconcile(app);
  expect((await read()).external.syncStatus).toBe('synced');
  expect((await send(lead, 'GET', '/supportGithub')).body.data.lastError).toBe(
    'GITHUB_UNREACHABLE',
  );
  answer = null;

  issues.delete(`${repo}#30`.toLowerCase());
  await reconcile(app);
  const failed = await read();
  expect(failed.external).toMatchObject({
    syncStatus: 'failed',
    syncError: 'GITHUB_NOT_FOUND',
  });
  await reconcile(app);
  const told = await app.container
    .resolve(databaseManagerToken)
    .connection()
    .query.selectFrom('supportNotices')
    .select('factKey')
    .where('type', '=', 'taskSyncFailed')
    .where('factKey', 'like', `taskSyncFailed:${mine.id as string}:%`)
    .execute();
  expect(told).toHaveLength(1);

  // It comes back when the issue does.
  issue(repo, 30, { title: 'Back' });
  await reconcile(app);
  expect((await read()).external.syncStatus).toBe('synced');
});

test('the webhook takes only what is signed, and applies issues', async ({
  app,
  testApp,
}) => {
  const { lead, follow, repo } = await world(testApp);
  issue(repo, 40);
  const mine = await follow(`${repo}#40`);
  const secret = await webhookSecret(app);
  const payload = (action: string, values: Partial<Issue> = {}) => ({
    action,
    repository: { full_name: repo },
    issue: {
      number: 40,
      title: 'From the webhook',
      body: 'Webhook body',
      state: 'closed',
      html_url: `${WEB}/${repo}/issues/40`,
      updated_at: tick(),
      ...values,
    },
  });
  expect(
    (await webhook(app, secret, 'issues', payload('closed'), 'sha256=00'))
      .status,
  ).toBe(401);
  const untouched = (await send(lead, 'GET', `/tasks/${mine.id}`)).body
    .data as Body;
  expect(untouched.status).toBe('todo');

  expect((await webhook(app, secret, 'ping', { zen: 'x' })).status).toBe(200);
  expect((await webhook(app, secret, 'issues', payload('closed'))).status).toBe(
    200,
  );
  const closed = (await send(lead, 'GET', `/tasks/${mine.id}`)).body
    .data as Body;
  expect(closed).toMatchObject({
    title: 'From the webhook',
    description: 'Webhook body',
    status: 'done',
  });
  expect(
    (await send(lead, 'GET', '/supportGithub')).body.data.lastWebhookAt,
  ).not.toBeNull();

  // One for a task we do not have is fine.
  expect(
    (
      await webhook(app, secret, 'issues', {
        ...payload('opened'),
        repository: { full_name: 'other/repo' },
      })
    ).status,
  ).toBe(200);

  expect(
    (await webhook(app, secret, 'issues', payload('deleted'))).status,
  ).toBe(200);
  expect(
    (await send(lead, 'GET', `/tasks/${mine.id}`)).body.data.external
      .syncStatus,
  ).toBe('failed');
});

test('a task can open a new issue as it is created, once however often it is sent', async ({
  testApp,
}) => {
  const { lead, repo } = await world(testApp);
  const body = {
    title: 'Scheduled workflows run twice',
    description: 'Seen by three customers since the last release.',
    ownerId: lead.user.id,
    dueAt: null,
    externalRepo: repo,
  };
  const before = created.length;
  const operationKey = `${Date.now()}.${randomUUID()}`;
  const made = await send(lead, 'POST', '/tasks', body, operationKey);
  expect(made.status).toBe(201);
  expect(created.length).toBe(before + 1);
  expect(created.at(-1)).toEqual({ title: body.title, body: body.description });
  expect(made.body.data).toMatchObject({
    title: body.title,
    description: body.description,
    external: { kind: 'issue', syncStatus: 'synced' },
  });
  expect(made.body.data.external.key).toBe(`${repo}#${500 + created.length}`);

  // The same request again answers the same task, and GitHub is not asked twice.
  const again = await send(lead, 'POST', '/tasks', body, operationKey);
  expect(again.body.data.id).toBe(made.body.data.id);
  expect(created.length).toBe(before + 1);

  // A title is needed, files cannot go, and it is one way or the other.
  for (const refused of [
    { ...body, title: undefined },
    { ...body, fileIds: ['f-1'] },
    { ...body, externalUrl: `${repo}#1` },
  ])
    expect((await send(lead, 'POST', '/tasks', refused)).status).toBe(400);
  expect(created.length).toBe(before + 1);
});

test('a task can follow an issue from its creation, or is not created at all', async ({
  testApp,
}) => {
  const { lead, agent, task, repo } = await world(testApp);
  const create = (body: Record<string, unknown>, who = lead) =>
    send(who, 'POST', '/tasks', {
      ownerId: lead.user.id,
      dueAt: null,
      ...body,
    });

  // Whoever may create a task learns where it can follow one.
  const platforms = await send(agent, 'GET', '/taskExternalPlatforms');
  expect(platforms.status).toBe(200);
  expect(platforms.body.data).toEqual([{ platform: 'github' }]);

  const open = issue(repo, 60, { title: 'Export fails', body: 'Steps' });
  const made = await create({ externalUrl: open.html_url });
  expect(made.status).toBe(201);
  expect(made.body.data).toMatchObject({
    title: 'Export fails',
    description: 'Steps',
    status: 'todo',
    available: [],
    external: { key: `${repo}#60`, kind: 'issue', syncStatus: 'synced' },
  });
  const entries = await send(
    lead,
    'GET',
    `/tasks/${made.body.data.id}/entries`,
  );
  expect(entries.body.data.map((e: Body) => e.action)).toEqual(
    expect.arrayContaining(['created', 'externalLinked']),
  );
  // Nothing of its own was written, so there is no note to keep.
  expect(entries.body.data.some((e: Body) => e.type === 'note')).toBe(false);

  // A closed one is done from the start.
  issue(repo, 61, { state: 'closed' });
  const closed = await create({ externalUrl: `${repo}#61` });
  expect(closed.body.data.status).toBe('done');

  // The same issue twice, a missing one, words of its own, or neither a title nor a link: no task.
  const count = async () =>
    (await send(lead, 'GET', '/tasks?view=all&pageSize=100')).body.meta.total;
  const before = await count();
  const twice = await create({ externalUrl: `${repo}#60` });
  expect(twice.status).toBe(400);
  expect(twice.body.error.reason).toBe('EXTERNAL_ALREADY_LINKED');
  // It names the task that follows it, for the form to offer it instead.
  expect(twice.body.error.metadata).toEqual({
    taskId: made.body.data.id,
    number: made.body.data.number,
  });
  const missing = await create({ externalUrl: `${repo}#999` });
  expect(missing.body.error.reason).toBe('GITHUB_NOT_FOUND');
  const bad = await create({ externalUrl: 'https://evil.test/a/b/issues/1' });
  expect(bad.status).toBe(400);
  expect(bad.body.error.fieldViolations[0].field).toBe('externalUrl');
  const both = await create({ externalUrl: `${repo}#60`, title: 'Ours' });
  expect(both.status).toBe(400);
  const neither = await create({});
  expect(neither.status).toBe(400);
  expect(await count()).toBe(before);

  // With the connection off there is nowhere to follow, and asking says so.
  await task();
  await send(lead, 'PUT', '/supportGithub', {
    enabled: false,
  });
  expect(
    (await send(agent, 'GET', '/taskExternalPlatforms')).body.data,
  ).toEqual([]);
  const off = await create({ externalUrl: `${repo}#62` });
  expect(off.body.error.reason).toBe('GITHUB_NOT_CONNECTED');
});

test('with the connection off, the webhook is refused', async ({
  app,
  testApp,
}) => {
  const { lead } = await world(testApp);
  await send(lead, 'PUT', '/supportGithub', {
    enabled: false,
  });
  expect((await webhook(app, 'x', 'issues', {})).status).toBe(401);
});

test('disconnecting forgets the token and the secret, while followed tasks keep what they read', async ({
  app,
  testApp,
}) => {
  const { lead, agent, follow, repo } = await world(testApp);
  issue(repo, 4, { title: 'Export fails on large files' });
  const mine = await follow(`${repo}#4`);
  const before = (await send(lead, 'GET', '/supportGithub/webhookSetup')).body
    .data.secret;

  expect((await send(agent, 'DELETE', '/supportGithub')).status).toBe(403);
  const gone = await send(lead, 'DELETE', '/supportGithub');
  expect(gone.status).toBe(200);
  expect(gone.body.data).toMatchObject({ configured: false, login: null });
  expect(await appService(app).record()).toBeUndefined();
  expect(
    (await send(lead, 'GET', '/supportGithub/webhookSetup')).body.data,
  ).toBeNull();
  expect((await webhook(app, 'x', 'issues', {})).status).toBe(401);
  const kept = await send(lead, 'GET', `/tasks/${mine.id}`);
  expect(kept.body.data.title).toBe('Export fails on large files');

  // Connecting again is the first time over: the token is asked for, and the webhook gets a new secret.
  expect((await send(lead, 'PUT', '/supportGithub', {})).status).toBe(400);
  expect(
    (
      await send(lead, 'PUT', '/supportGithub', {
        token: GOOD_TOKEN,
      })
    ).body.data,
  ).toMatchObject({ configured: true, enabled: true });
  expect(
    (await send(lead, 'GET', '/supportGithub/webhookSetup')).body.data.secret,
  ).not.toBe(before);
});

test("the demo's tasks are never read from GitHub, nor changed by its webhook", async ({
  app,
  testApp,
}) => {
  const { lead, follow, repo } = await world(testApp);
  issue(repo, 50, { title: 'As the story says' });
  const mine = await follow(`${repo}#50`);
  // Tracked as the demo import tracks what it writes.
  await app.container
    .resolve(databaseManagerToken)
    .connection()
    .query.insertInto('supportDemoRecords')
    .values({
      id: randomUUID(),
      collection: 'tasks',
      recordId: String(mine.id),
      createdAt: new Date(),
    })
    .execute();
  const read = async () =>
    (await send(lead, 'GET', `/tasks/${mine.id}`)).body.data as Body;

  issue(repo, 50, { title: 'Renamed there', state: 'closed' });
  await reconcile(app);
  expect(await read()).toMatchObject({
    title: 'As the story says',
    status: 'todo',
  });

  const secret = await webhookSecret(app);
  expect(
    (
      await webhook(app, secret, 'issues', {
        action: 'closed',
        repository: { full_name: repo },
        issue: {
          number: 50,
          title: 'From the webhook',
          body: null,
          state: 'closed',
          html_url: `${WEB}/${repo}/issues/50`,
          updated_at: tick(),
        },
      })
    ).status,
  ).toBe(200);
  expect(await read()).toMatchObject({
    title: 'As the story says',
    status: 'todo',
  });
});

test("the demo's connection plays GitHub with its made-up repository, and reads nothing", async ({
  app,
  testApp,
}) => {
  const { lead, agent } = await world(testApp);
  const service = appService(app);
  // Only where there is none.
  expect(await service.createDemoConnection()).toBeNull();
  await send(lead, 'DELETE', '/supportGithub');
  expect(await service.createDemoConnection()).toBe(service.connectionId);

  expect((await send(lead, 'GET', '/supportGithub')).body.data).toMatchObject({
    configured: true,
    enabled: true,
    demo: true,
    login: 'perchwood-demo',
  });
  expect(
    (await send(agent, 'GET', '/taskGithubRepositories')).body.data,
  ).toEqual([{ fullName: 'perchwood-demo/perchwood-erp', private: false }]);

  // A new issue goes to the made-up repository, numbered after the demo's own.
  const opened = await send(lead, 'POST', '/tasks', {
    title: 'Export fails',
    description: null,
    ownerId: lead.user.id,
    dueAt: null,
    externalRepo: 'perchwood-demo/perchwood-erp',
  });
  expect(opened.status).toBe(201);
  expect(opened.body.data.external).toMatchObject({
    key: 'perchwood-demo/perchwood-erp#4831',
  });
  // Another repository is one the token cannot see.
  expect(
    (
      await send(lead, 'POST', '/tasks', {
        title: 'Elsewhere',
        description: null,
        ownerId: lead.user.id,
        dueAt: null,
        externalRepo: 'noco/app',
      })
    ).body.error.reason,
  ).toBe('GITHUB_NOT_FOUND');
  // An issue of its own is answered as an open one.
  const linked = await send(lead, 'POST', '/tasks', {
    ownerId: lead.user.id,
    dueAt: null,
    externalUrl: 'perchwood-demo/perchwood-erp#12',
  });
  expect(linked.status).toBe(201);
  expect(linked.body.data).toMatchObject({
    title: 'Issue #12',
    status: 'todo',
  });

  // Saving keeps it the demo's; a real token makes it real.
  expect(
    (await send(lead, 'PUT', '/supportGithub', {})).body.data,
  ).toMatchObject({ demo: true });
  expect(
    (
      await send(lead, 'PUT', '/supportGithub', {
        token: GOOD_TOKEN,
      })
    ).body.data,
  ).toMatchObject({ demo: false });
});
