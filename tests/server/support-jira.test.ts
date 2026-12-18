import { createHmac, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import type { Application } from '@nocobase/app-server/application';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect } from 'vitest';

import { supportJiraToken } from '../../server/providers/support-jira.js';
import { adfToMarkdown, markdownToAdf } from '@nocobase/app-plugin-jira/server';
import { parseJiraRef } from '@nocobase/app-plugin-jira/server';
import { jiraWebhookRoutes } from '../../server/routes/support/jira.js';
import { createStandaloneServer } from '../../server/standalone.js';
import { drainInbox, syncNow } from '../helpers/issue-tracking.js';

// Jira Cloud is played by a local server, so the gateway's real requests are what is tested.
const EMAIL = 'bot@noco.test';
const TOKEN = 'jira-api-token';
const PORT = 51000 + Math.floor(Math.random() * 9000);
const SITE = `http://127.0.0.1:${PORT}`;

interface Issue {
  id: string;
  key: string;
  fields: {
    summary: string;
    description: unknown;
    updated: string;
    status: { statusCategory: { key: string } };
  };
}

const PROJECTS = [
  { id: '1', key: 'SUP', name: 'Support', isPrivate: false },
  { id: '2', key: 'OPS', name: 'Operations', isPrivate: true },
];

let jira: Server;
const issues = new Map<string, Issue>();
const created: Record<string, any>[] = [];
/** What reached an issue's Attachments. */
const attachments: { key: string; name: string }[] = [];
let ids = 10_000;
let clock = Date.parse('2026-11-01T00:00:00Z');
// As Jira writes it: an offset without its colon.
const tick = () =>
  new Date((clock += 60_000)).toISOString().replace('Z', '+0000');

function issue(key: string, values: Partial<Issue['fields']> = {}): Issue {
  const existing = [...issues.values()].find((one) => one.key === key);
  const value: Issue = {
    id: existing?.id ?? String(++ids),
    key,
    fields: {
      summary: `Issue ${key}`,
      description: markdownToAdf(`Body ${key}`),
      updated: tick(),
      status: { statusCategory: { key: 'indeterminate' } },
      ...values,
    },
  };
  issues.set(value.id, value);
  return value;
}

const find = (idOrKey: string): Issue | undefined =>
  issues.get(idOrKey) ??
  [...issues.values()].find((one) => one.key === idOrKey.toUpperCase());

beforeAll(async () => {
  jira = createServer((request, response) => {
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
      const expected = `Basic ${Buffer.from(`${EMAIL}:${TOKEN}`).toString('base64')}`;
      if (request.headers.authorization !== expected) {
        send(401);
        return;
      }
      const url = new URL(request.url ?? '/', SITE);
      if (url.pathname === '/rest/api/3/myself') {
        send(200, { emailAddress: EMAIL, displayName: 'Noco Bot' });
        return;
      }
      if (url.pathname === '/rest/api/3/project/search') {
        send(200, { values: PROJECTS });
        return;
      }
      const project = /^\/rest\/api\/3\/project\/([^/]+)$/u.exec(url.pathname);
      if (project) {
        const found = PROJECTS.find((one) => one.key === project[1]);
        if (!found) send(404);
        else
          send(200, {
            ...found,
            issueTypes: [
              { id: '10003', name: 'Epic', subtask: false, hierarchyLevel: 1 },
              { id: '10002', name: 'Sub-task', subtask: true },
              { id: '10001', name: 'Task', subtask: false, hierarchyLevel: 0 },
            ],
          });
        return;
      }
      const attaching = /^\/rest\/api\/3\/issue\/([^/]+)\/attachments$/u.exec(
        url.pathname,
      );
      if (attaching && request.method === 'POST') {
        if (request.headers['x-atlassian-token'] !== 'no-check') {
          send(403);
          return;
        }
        const name = /filename="([^"]+)"/u.exec(raw)?.[1] ?? '';
        attachments.push({ key: decodeURIComponent(attaching[1]!), name });
        send(200, [
          {
            id: String(attachments.length),
            filename: name,
            content: `${SITE}/rest/api/3/attachment/content/${attachments.length}`,
          },
        ]);
        return;
      }
      const updating = /^\/rest\/api\/3\/issue\/([^/]+)$/u.exec(url.pathname);
      if (updating && request.method === 'PUT') {
        const target = find(decodeURIComponent(updating[1]!));
        if (!target) {
          send(404);
          return;
        }
        const body = JSON.parse(raw) as { fields: Record<string, unknown> };
        target.fields.description = body.fields.description;
        send(204);
        return;
      }
      // Who an issue in a project can be assigned to: a person, an app and someone deactivated.
      if (url.pathname === '/rest/api/3/user/assignable/search') {
        send(
          200,
          url.searchParams.get('project') === 'SUP'
            ? [
                {
                  accountId: 'acc-ada',
                  accountType: 'atlassian',
                  displayName: 'Ada Lovelace',
                  emailAddress: 'ada@noco.test',
                  active: true,
                },
                {
                  accountId: 'acc-bot',
                  accountType: 'app',
                  displayName: 'Automation',
                  active: true,
                },
                {
                  accountId: 'acc-gone',
                  accountType: 'atlassian',
                  displayName: 'Gone',
                  active: false,
                },
              ]
            : [],
        );
        return;
      }
      if (url.pathname === '/rest/api/3/issue' && request.method === 'POST') {
        const body = JSON.parse(raw) as { fields: Record<string, any> };
        created.push(body.fields);
        const made = issue(
          `${String(body.fields.project.key)}-${300 + created.length}`,
          {
            summary: String(body.fields.summary),
            description: body.fields.description ?? null,
          },
        );
        send(201, { id: made.id, key: made.key });
        return;
      }
      const one = /^\/rest\/api\/3\/issue\/([^/]+)$/u.exec(url.pathname);
      const found = one ? find(decodeURIComponent(one[1]!)) : undefined;
      if (found) send(200, found);
      else send(404);
    });
  });
  await new Promise<void>((resolve) => {
    jira.listen(PORT, '127.0.0.1', resolve);
  });
});
afterAll(async () => {
  jira.closeAllConnections();
  await new Promise((resolve) => jira.close(resolve));
});

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    // The fake platform runs on this machine, over plain HTTP.
    connections: { allowPrivateTargets: true },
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
): Promise<{ status: number; body: Body; headers: Headers }> {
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
    headers: response.headers,
  };
}

let people = 0;
async function person(testApp: TestApp, admin: Session, sets: string[]) {
  const username = `jira${++people}`;
  const password = 'Support-test-123!';
  const made = await send(admin, 'POST', '/users', {
    name: username,
    username,
    email: `${username}@example.test`,
    password,
    roleScopes: { app: sets },
  });
  expect(made.status).toBe(201);
  return signIn(testApp, { username, password });
}

async function world(testApp: TestApp) {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, ['support-supervisor']);
  const agent = await person(testApp, admin, ['support-agent']);
  return { lead, agent };
}

const service = (app: { container: any }) =>
  app.container.resolve(supportJiraToken);

async function webhook(app: unknown, secret: string, payload: unknown) {
  const body = JSON.stringify(payload);
  const routes = await jiraWebhookRoutes.createRouter(
    app as unknown as Application,
  );
  const response = await routes.request('/webhooks/jira', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hub-signature': `sha256=${createHmac('sha256', secret)
        .update(body)
        .digest('hex')}`,
    },
    body,
  });
  await drainInbox(app as { container: any });
  return response;
}

test('reads a Jira link or SUP-12, with the site a link names, and writes descriptions both ways', () => {
  expect(parseJiraRef('sup-12')).toEqual({ key: 'SUP-12' });
  expect(parseJiraRef('https://acme.atlassian.net/browse/SUP-12')).toEqual({
    key: 'SUP-12',
    site: 'https://acme.atlassian.net',
  });
  expect(
    parseJiraRef(
      'https://acme.atlassian.net/jira/software/projects/SUP/boards/1?selectedIssue=SUP-7',
    ),
  ).toEqual({ key: 'SUP-7', site: 'https://acme.atlassian.net' });
  expect(parseJiraRef('noco/app#12')).toBe(null);
  expect(adfToMarkdown(markdownToAdf('One\ntwo\n\nThree'))).toBe(
    'One\ntwo\n\nThree',
  );
  expect(
    adfToMarkdown({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'See ' },
            {
              type: 'text',
              text: 'the log',
              marks: [{ type: 'link', attrs: { href: 'https://x.test' } }],
            },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'a' }] },
              ],
            },
          ],
        },
      ],
    }),
  ).toBe('See [the log](https://x.test)\n\n- a');
});

test('settings check the site, the email and the token, and only supervisors reach them', async ({
  testApp,
}) => {
  const { lead, agent } = await world(testApp);
  expect(
    (
      await send(lead, 'PUT', '/supportJira', {
        site: SITE,
        email: EMAIL,
        token: 'wrong',
      })
    ).body.error.reason,
  ).toBe('JIRA_CREDENTIALS_REFUSED');
  const saved = await send(lead, 'PUT', '/supportJira', {
    site: `${SITE}/`,
    email: EMAIL,
    token: TOKEN,
  });
  expect(saved.status).toBe(200);
  expect(saved.body.data).toMatchObject({
    configured: true,
    site: SITE,
    login: EMAIL,
    demo: false,
  });
  expect(JSON.stringify(saved.body)).not.toContain(TOKEN);
  // The webhook's secret is answered in plain text, so no browser or shared cache keeps it.
  const setup = await send(lead, 'GET', '/supportJira/webhookSetup');
  expect(setup.body.data.secret).toEqual(expect.any(String));
  expect(setup.headers.get('cache-control')).toBe('private, no-store');
  // Saving again without the token keeps it.
  expect((await send(lead, 'PUT', '/supportJira', {})).body.data).toMatchObject(
    { configured: true, login: EMAIL },
  );
  // A site is an address and nothing more: a query or fragment could cut off the API path the token is sent to.
  for (const site of [`${SITE}/api/healthz#`, `${SITE}/?`])
    expect((await send(lead, 'PUT', '/supportJira', { site })).status).toBe(
      400,
    );
  // The saved token was given for this site: another site needs it typed again, and nothing is saved without it.
  const moved = await send(lead, 'PUT', '/supportJira', {
    site: 'http://127.0.0.2:9',
  });
  expect(moved.status).toBe(400);
  expect(moved.body.error.fieldViolations).toContainEqual(
    expect.objectContaining({ field: 'token' }),
  );
  expect((await send(lead, 'GET', '/supportJira')).body.data.site).toBe(SITE);
  expect((await send(agent, 'GET', '/supportJira')).status).toBe(403);
  expect(
    (await send(agent, 'GET', '/taskExternalPlatforms')).body.data,
  ).toContainEqual({ platform: 'jira' });
});

test('a task follows a Jira issue, opens one, and follows it as it is done, moved or deleted', async ({
  app,
  testApp,
}) => {
  const { lead } = await world(testApp);
  await send(lead, 'PUT', '/supportJira', {
    site: SITE,
    email: EMAIL,
    token: TOKEN,
  });
  const followed = issue('SUP-12', { summary: 'Export times out' });
  const made = await send(lead, 'POST', '/tasks', {
    ownerId: lead.user.id,
    dueAt: null,
    externalUrl: `${SITE}/browse/SUP-12`,
    externalPlatform: 'jira',
  });
  expect(made.status).toBe(201);
  expect(made.body.data).toMatchObject({
    title: 'Export times out',
    description: 'Body SUP-12',
    status: 'todo',
    external: {
      platform: 'jira',
      key: 'SUP-12',
      url: `${SITE}/browse/SUP-12`,
    },
  });
  const taskId = String(made.body.data.id);
  // A link to another site is not this connection's.
  expect(
    (
      await send(lead, 'POST', '/tasks', {
        ownerId: lead.user.id,
        dueAt: null,
        externalUrl: 'https://elsewhere.atlassian.net/browse/SUP-12',
        externalPlatform: 'jira',
      })
    ).body.error.reason,
  ).toBe('JIRA_NOT_FOUND');

  // A new issue, its words written as Jira writes a description, in the project's Task type.
  const opened = await send(lead, 'POST', '/tasks', {
    title: 'Import stalls',
    description: 'At 60%\nthen stops',
    ownerId: lead.user.id,
    dueAt: null,
    externalRepo: 'OPS',
    externalPlatform: 'jira',
  });
  expect(opened.status).toBe(201);
  expect(opened.body.data.external).toMatchObject({
    platform: 'jira',
    key: 'OPS-301',
  });
  expect(created.at(-1)).toMatchObject({
    project: { key: 'OPS' },
    issuetype: { id: '10001' },
    summary: 'Import stalls',
  });
  expect(adfToMarkdown(created.at(-1)?.description)).toBe('At 60%\nthen stops');

  // Moved to another project and done there: the task follows it by its id.
  issues.set(followed.id, {
    ...followed,
    key: 'OPS-77',
    fields: {
      ...followed.fields,
      updated: tick(),
      status: { statusCategory: { key: 'done' } },
    },
  });
  const secret = String((await service(app).open())?.secrets.webhookSecret);
  expect(
    (
      await webhook(app, secret, {
        webhookEvent: 'jira:issue_updated',
        issue: { id: followed.id, key: 'OPS-77' },
      })
    ).status,
  ).toBe(200);
  expect((await send(lead, 'GET', `/tasks/${taskId}`)).body.data).toMatchObject(
    { status: 'done', external: { key: 'OPS-77' } },
  );

  // A delivery signed with anything else is refused; a deleted issue leaves the task saying so.
  expect(
    (
      await webhook(app, 'wrong', {
        webhookEvent: 'jira:issue_deleted',
        issue: { id: followed.id },
      })
    ).status,
  ).toBe(401);
  expect(
    (
      await webhook(app, secret, {
        webhookEvent: 'jira:issue_deleted',
        issue: { id: followed.id },
      })
    ).status,
  ).toBe(200);
  expect(
    (await send(lead, 'GET', `/tasks/${taskId}`)).body.data.external,
  ).toMatchObject({ syncStatus: 'failed', syncError: 'JIRA_NOT_FOUND' });

  // The schedule reads the others again.
  issue('OPS-301', { status: { statusCategory: { key: 'done' } } });
  await syncNow(app, service(app).connectionId);
  expect(
    (await send(lead, 'GET', `/tasks/${String(opened.body.data.id)}`)).body.data
      .status,
  ).toBe('done');
});

test('a new Jira issue can be given to one of the project’s assignable people, not an app', async ({
  testApp,
}) => {
  const { lead } = await world(testApp);
  await send(lead, 'PUT', '/supportJira', {
    site: SITE,
    email: EMAIL,
    token: TOKEN,
  });
  const listed = await send(
    lead,
    'GET',
    '/taskExternalAssignees?platform=jira&repo=SUP',
  );
  expect(listed.status).toBe(200);
  expect(listed.body.data).toEqual([
    { id: 'acc-ada', name: 'Ada Lovelace', detail: 'ada@noco.test' },
  ]);
  const opened = await send(lead, 'POST', '/tasks', {
    title: 'Export stalls',
    ownerId: lead.user.id,
    dueAt: null,
    externalRepo: 'SUP',
    externalPlatform: 'jira',
    externalAssignee: 'acc-ada',
  });
  expect(opened.status).toBe(201);
  expect(created.at(-1)).toMatchObject({ assignee: { accountId: 'acc-ada' } });
});

test("the demo's Jira connection plays Jira with its made-up project", async ({
  app,
  testApp,
}) => {
  const { lead, agent } = await world(testApp);
  await send(lead, 'DELETE', '/supportJira');
  expect(await service(app).createDemoConnection()).toBe(
    service(app).connectionId,
  );
  expect((await send(lead, 'GET', '/supportJira')).body.data).toMatchObject({
    demo: true,
    site: 'https://perchwood-demo.atlassian.net',
  });
  expect(
    (await send(agent, 'GET', '/taskExternalContainers?platform=jira')).body
      .data,
  ).toEqual([{ fullName: 'SUP', name: 'Perchwood Support', private: false }]);
  const opened = await send(lead, 'POST', '/tasks', {
    title: 'Export fails',
    ownerId: lead.user.id,
    dueAt: null,
    externalRepo: 'SUP',
    externalPlatform: 'jira',
  });
  expect(opened.status).toBe(201);
  expect(opened.body.data.external).toMatchObject({
    platform: 'jira',
    key: 'SUP-311',
  });
  // Saving the demo's connection again keeps it the demo's.
  expect((await send(lead, 'PUT', '/supportJira', {})).body.data).toMatchObject(
    { demo: true },
  );
});

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);

test('a new Jira issue takes the task’s files: attached once it exists, its description linking them there', async ({
  testApp,
}) => {
  const { lead } = await world(testApp);
  await send(lead, 'PUT', '/supportJira', {
    site: SITE,
    email: EMAIL,
    token: TOKEN,
  });
  const upload = async (name: string) => {
    const form = new FormData();
    form.append('file', new File([PNG], name, { type: 'image/png' }));
    const body = (await (
      await lead.fetch('/supportFiles/uploadOne', {
        method: 'POST',
        headers: { origin: 'http://localhost' },
        body: form,
      })
    ).json()) as Body;
    return String(body.data.record.id);
  };
  const shot = await upload('shot.png');
  const log = await upload('trace.png');
  const before = attachments.length;
  const made = await send(lead, 'POST', '/tasks', {
    title: 'Blank page',
    description: `Seen like this:\n\n![shot.png](attachment://${shot})`,
    ownerId: lead.user.id,
    dueAt: null,
    fileIds: [shot, log],
    externalRepo: 'SUP',
    externalPlatform: 'jira',
  });
  expect(made.status).toBe(201);
  const key = String(made.body.data.external.key);
  expect(attachments.slice(before)).toEqual([
    { key, name: 'shot.png' },
    { key, name: 'trace.png' },
  ]);
  // Opened without the link, then written again with it.
  expect(adfToMarkdown(created.at(-1)?.description)).toBe(
    'Seen like this:\n\nshot.png',
  );
  const linked = `Seen like this:\n\n[shot.png](${SITE}/rest/api/3/attachment/content/${before + 1})`;
  expect(adfToMarkdown(find(key)?.fields.description)).toBe(linked);
  expect(made.body.data.description).toBe(linked);
});

test('opening a task reads its Jira issue again at once, unless it was just read', async ({
  app,
  testApp,
}) => {
  const { lead } = await world(testApp);
  await send(lead, 'PUT', '/supportJira', {
    site: SITE,
    email: EMAIL,
    token: TOKEN,
  });
  const followed = issue('SUP-40', { summary: 'Before' });
  const made = await send(lead, 'POST', '/tasks', {
    ownerId: lead.user.id,
    dueAt: null,
    externalUrl: 'SUP-40',
    externalPlatform: 'jira',
  });
  const taskId = String(made.body.data.id);
  issues.set(followed.id, {
    ...followed,
    fields: { ...followed.fields, summary: 'After', updated: tick() },
  });
  // Just linked, so just read: not asked again.
  expect(
    (await send(lead, 'POST', `/tasks/${taskId}/externalRefresh`)).body.data
      .title,
  ).toBe('Before');
  await app.container
    .resolve(databaseManagerToken)
    .connection()
    .query.updateTable('issueLinks')
    .set({ syncedAt: new Date(Date.now() - 60_000) })
    .where('subjectId', '=', taskId)
    .execute();
  const refreshed = await send(
    lead,
    'POST',
    `/tasks/${taskId}/externalRefresh`,
  );
  expect(refreshed.status).toBe(200);
  expect(refreshed.body.data.title).toBe('After');
  // A task that follows no issue reads as it is.
  const ours = await send(lead, 'POST', '/tasks', {
    title: 'Ours',
    ownerId: lead.user.id,
    dueAt: null,
  });
  expect(
    (
      await send(
        lead,
        'POST',
        `/tasks/${String(ours.body.data.id)}/externalRefresh`,
      )
    ).body.data.title,
  ).toBe('Ours');
});
