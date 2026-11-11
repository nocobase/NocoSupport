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

import { supportLinearToken } from '../../server/providers/support-linear.js';
import { parseLinearRef } from '../../server/providers/support-linear/gateway.js';
import { linearWebhookRoutes } from '../../server/routes/support/linear.js';
import { createStandaloneServer } from '../../server/standalone.js';

// Linear is played by a local GraphQL server, so the gateway's real requests are what is tested.
const GOOD_KEY = 'lin_api_good';
const PORT = 51000 + Math.floor(Math.random() * 9000);
const WEB = 'https://linear.test';

interface Issue {
  id: string;
  identifier: string;
  title: string;
  description: string | null;
  url: string;
  updatedAt: string;
  state: { type: string };
  assignee?: { name: string } | null;
}

const TEAMS = [
  { id: 'team-eng', key: 'ENG', name: 'Engineering', private: false },
  { id: 'team-ops', key: 'OPS', name: 'Operations', private: true },
];

let linear: Server;
const issues = new Map<string, Issue>();
const created: Record<string, unknown>[] = [];
/** What reached the upload address: the path and the bytes. */
const uploads: { path: string; size: number; type: string }[] = [];
let clock = Date.parse('2026-11-01T00:00:00Z');
const tick = () => new Date((clock += 60_000)).toISOString();

function issue(identifier: string, values: Partial<Issue> = {}): Issue {
  const existing = [...issues.values()].find(
    (one) => one.identifier === identifier,
  );
  const value: Issue = {
    id: existing?.id ?? randomUUID(),
    identifier,
    title: `Issue ${identifier}`,
    description: `Body ${identifier}`,
    url: `${WEB}/noco/issue/${identifier}/slug`,
    updatedAt: tick(),
    state: { type: 'started' },
    ...values,
  };
  issues.set(value.id, value);
  return value;
}

const find = (id: string): Issue | undefined =>
  issues.get(id) ??
  [...issues.values()].find((one) => one.identifier === id.toUpperCase());

beforeAll(async () => {
  linear = createServer((request, response) => {
    let raw = '';
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
      raw += String(chunk);
    });
    request.on('end', () => {
      // Linear's storage takes the bytes at the address it gave, without the API key.
      if (request.method === 'PUT' && request.url?.startsWith('/upload/')) {
        uploads.push({
          path: request.url,
          size: Buffer.concat(chunks).byteLength,
          type: String(request.headers['content-type']),
        });
        response.statusCode = 200;
        response.end();
        return;
      }
      const send = (value: unknown, status = 200) => {
        response.statusCode = status;
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(value));
      };
      if (request.headers.authorization !== GOOD_KEY) {
        send(
          {
            errors: [
              {
                message: 'Authentication required, not authenticated',
                extensions: { type: 'authentication error' },
              },
            ],
          },
          400,
        );
        return;
      }
      const { query, variables } = JSON.parse(raw) as {
        query: string;
        variables: Record<string, any>;
      };
      if (query.includes('viewer')) {
        send({
          data: { viewer: { name: 'Noco Bot', email: 'bot@noco.test' } },
        });
        return;
      }
      // A team's members, who an issue in it can be assigned to; one has left.
      if (query.includes('members(')) {
        const team = TEAMS.find((one) => one.key === variables.key);
        send({
          data: {
            teams: {
              nodes: team
                ? [
                    {
                      members: {
                        nodes: [
                          {
                            id: 'user-ada',
                            name: 'Ada Lovelace',
                            displayName: 'ada',
                            email: 'ada@noco.test',
                            active: true,
                          },
                          {
                            id: 'user-gone',
                            name: 'Gone',
                            displayName: 'gone',
                            email: 'gone@noco.test',
                            active: false,
                          },
                        ],
                      },
                    },
                  ]
                : [],
            },
          },
        });
        return;
      }
      if (query.includes('teams(filter')) {
        send({
          data: {
            teams: {
              nodes: TEAMS.filter((team) => team.key === variables.key),
            },
          },
        });
        return;
      }
      if (query.includes('teams(first')) {
        send({ data: { teams: { nodes: TEAMS } } });
        return;
      }
      if (query.includes('fileUpload')) {
        const n = uploads.length + 1;
        send({
          data: {
            fileUpload: {
              success: true,
              uploadFile: {
                uploadUrl: `http://127.0.0.1:${PORT}/upload/${n}`,
                assetUrl: `https://uploads.linear.test/${n}/${String(variables.filename)}`,
                headers: [{ key: 'x-goog-meta-test', value: 'yes' }],
              },
            },
          },
        });
        return;
      }
      if (query.includes('issueCreate')) {
        const input = variables.input as {
          teamId: string;
          title: string;
          description?: string;
          assigneeId?: string;
        };
        created.push(input);
        const team = TEAMS.find((one) => one.id === input.teamId)!;
        const made = issue(`${team.key}-${200 + created.length}`, {
          title: input.title,
          description: input.description ?? null,
          assignee:
            input.assigneeId === 'user-ada' ? { name: 'Ada Lovelace' } : null,
        });
        send({ data: { issueCreate: { success: true, issue: made } } });
        return;
      }
      if (query.includes('issue(id')) {
        const found = find(String(variables.id));
        if (found) send({ data: { issue: found } });
        else
          send({
            data: null,
            errors: [{ message: 'Entity not found: Issue' }],
          });
        return;
      }
      send({ errors: [{ message: 'Unknown query' }] }, 400);
    });
  });
  await new Promise<void>((resolve) => {
    linear.listen(PORT, '127.0.0.1', resolve);
  });
});
afterAll(async () => {
  linear.closeAllConnections();
  await new Promise((resolve) => linear.close(resolve));
});

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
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
    supportSlack: { socketMode: false },
    supportLinear: {
      apiUrl: `http://127.0.0.1:${PORT}/graphql`,
      webUrl: WEB,
    },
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
): Promise<{ status: number; body: Body }> {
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

let people = 0;
async function person(testApp: TestApp, admin: Session, sets: string[]) {
  const username = `lin${++people}`;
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
  app.container.resolve(supportLinearToken);

async function webhook(app: unknown, secret: string, payload: unknown) {
  const body = JSON.stringify(payload);
  const routes = await linearWebhookRoutes.createRouter(
    app as unknown as Application,
  );
  return routes.request('/webhooks/linear', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'linear-signature': createHmac('sha256', secret)
        .update(body)
        .digest('hex'),
    },
    body,
  });
}

test('reads a pasted Linear link or ENG-123, and only from Linear', () => {
  expect(parseLinearRef('eng-12', WEB)).toEqual({ id: 'ENG-12' });
  expect(parseLinearRef(`${WEB}/noco/issue/ENG-12/some-slug`, WEB)).toEqual({
    id: 'ENG-12',
  });
  expect(parseLinearRef(`${WEB}/issue/OPS-3`, WEB)).toEqual({ id: 'OPS-3' });
  expect(parseLinearRef('https://elsewhere.test/noco/issue/ENG-12', WEB)).toBe(
    null,
  );
  expect(parseLinearRef('noco/app#12', WEB)).toBe(null);
});

test('settings check the key and the team, keep the team as Linear writes it, and only supervisors reach them', async ({
  testApp,
}) => {
  const { lead, agent } = await world(testApp);
  expect(
    (
      await send(lead, 'PUT', '/supportLinear', {
        token: 'lin_api_bad',
        defaultRepo: null,
      })
    ).body.error.reason,
  ).toBe('LINEAR_CREDENTIALS_REFUSED');
  expect(
    (
      await send(lead, 'PUT', '/supportLinear', {
        token: GOOD_KEY,
        defaultRepo: 'NOPE',
      })
    ).body.error.reason,
  ).toBe('LINEAR_TEAM_NOT_FOUND');
  const saved = await send(lead, 'PUT', '/supportLinear', {
    token: GOOD_KEY,
    defaultRepo: 'eng',
  });
  expect(saved.status).toBe(200);
  expect(saved.body.data).toMatchObject({
    configured: true,
    login: 'bot@noco.test',
    defaultRepo: 'ENG',
    webhookSigned: false,
    demo: false,
  });
  expect(JSON.stringify(saved.body)).not.toContain(GOOD_KEY);
  expect(
    (await send(lead, 'POST', '/supportLinear/repositories', {})).body.data,
  ).toEqual([
    { fullName: 'ENG', name: 'Engineering', private: false },
    { fullName: 'OPS', name: 'Operations', private: true },
  ]);
  expect((await send(agent, 'GET', '/supportLinear')).status).toBe(403);
  // Tasks see Linear among the platforms, and its teams as where a new issue goes.
  expect(
    (await send(agent, 'GET', '/taskExternalPlatforms')).body.data,
  ).toContainEqual({ platform: 'linear', defaultRepo: 'ENG' });
  expect(
    (await send(agent, 'GET', '/taskExternalContainers?platform=linear')).body
      .data,
  ).toHaveLength(2);
});

test('a task follows a Linear issue, opens one, and follows it as it is done, moved or removed', async ({
  app,
  testApp,
}) => {
  const { lead } = await world(testApp);
  await send(lead, 'PUT', '/supportLinear', {
    token: GOOD_KEY,
    defaultRepo: 'ENG',
    webhookSecret: 'linear-signing-secret',
  });
  const followed = issue('ENG-12', { title: 'Export times out' });
  const made = await send(lead, 'POST', '/tasks', {
    ownerId: lead.user.id,
    dueAt: null,
    externalUrl: `${WEB}/noco/issue/ENG-12/export-times-out`,
  });
  expect(made.status).toBe(201);
  expect(made.body.data).toMatchObject({
    title: 'Export times out',
    status: 'todo',
    external: { platform: 'linear', key: 'ENG-12', syncStatus: 'synced' },
  });
  const taskId = String(made.body.data.id);

  // A new issue in a team, which the task then follows.
  const opened = await send(lead, 'POST', '/tasks', {
    title: 'Import stalls',
    description: 'At 60%',
    ownerId: lead.user.id,
    dueAt: null,
    externalRepo: 'OPS',
    externalPlatform: 'linear',
  });
  expect(opened.status).toBe(201);
  expect(opened.body.data.external).toMatchObject({
    platform: 'linear',
    key: 'OPS-201',
  });
  expect(created.at(-1)).toMatchObject({
    teamId: 'team-ops',
    title: 'Import stalls',
    description: 'At 60%',
  });
  // A team written wrong is refused.
  expect(
    (
      await send(lead, 'POST', '/tasks', {
        title: 'Elsewhere',
        ownerId: lead.user.id,
        dueAt: null,
        externalRepo: 'not a team',
        externalPlatform: 'linear',
      })
    ).body.error.reason,
  ).toBe('INVALID_INPUT');

  // Moved to another team and completed there: the task follows it by its id.
  issue('ENG-12', {
    id: followed.id,
    identifier: 'OPS-77',
    url: `${WEB}/noco/issue/OPS-77/export-times-out`,
    state: { type: 'completed' },
  });
  issues.delete(
    [...issues.entries()].find(([, one]) => one.identifier === 'ENG-12')?.[0] ??
      '',
  );
  expect(
    (
      await webhook(app, 'linear-signing-secret', {
        action: 'update',
        type: 'Issue',
        data: { id: followed.id },
        webhookTimestamp: Date.now(),
      })
    ).status,
  ).toBe(200);
  const done = await send(lead, 'GET', `/tasks/${taskId}`);
  expect(done.body.data).toMatchObject({
    status: 'done',
    external: { key: 'OPS-77' },
  });

  // A delivery signed with anything else is refused; a removed issue leaves the task saying so.
  expect(
    (
      await webhook(app, 'wrong', {
        action: 'remove',
        type: 'Issue',
        data: { id: followed.id },
        webhookTimestamp: Date.now(),
      })
    ).status,
  ).toBe(401);
  expect(
    (
      await webhook(app, 'linear-signing-secret', {
        action: 'remove',
        type: 'Issue',
        data: { id: followed.id },
        webhookTimestamp: Date.now(),
      })
    ).status,
  ).toBe(200);
  expect(
    (await send(lead, 'GET', `/tasks/${taskId}`)).body.data.external,
  ).toMatchObject({ syncStatus: 'failed', syncError: 'LINEAR_NOT_FOUND' });

  // The schedule reads the others again.
  const other = issue('OPS-201', { state: { type: 'canceled' } });
  expect(other.identifier).toBe('OPS-201');
  await service(app).reconcile(new Date(Date.now() + 10 * 60_000));
  expect(
    (await send(lead, 'GET', `/tasks/${String(opened.body.data.id)}`)).body.data
      .status,
  ).toBe('done');
});

test('a new Linear issue can be given to one of the team’s members, who need not be the task’s owner', async ({
  app,
  testApp,
}) => {
  const { lead } = await world(testApp);
  await send(lead, 'PUT', '/supportLinear', {
    token: GOOD_KEY,
    defaultRepo: 'ENG',
  });
  const listed = await send(
    lead,
    'GET',
    '/taskExternalAssignees?platform=linear&repo=OPS',
  );
  expect(listed.status).toBe(200);
  expect(listed.body.data).toEqual([
    { id: 'user-ada', name: 'Ada Lovelace', detail: 'ada@noco.test' },
  ]);
  // Something that is no team lists nobody rather than asking Linear.
  expect(
    (await send(lead, 'GET', '/taskExternalAssignees?platform=linear&repo=a/b'))
      .body.data,
  ).toEqual([]);

  const opened = await send(lead, 'POST', '/tasks', {
    title: 'Export stalls',
    ownerId: lead.user.id,
    dueAt: null,
    externalRepo: 'OPS',
    externalPlatform: 'linear',
    externalAssignee: 'user-ada',
  });
  expect(opened.status).toBe(201);
  expect(created.at(-1)).toMatchObject({
    teamId: 'team-ops',
    assigneeId: 'user-ada',
  });
  // The task shows who it went to there, and follows a change there.
  const openedId = String(opened.body.data.id);
  const read = async (): Promise<unknown> =>
    (await send(lead, 'GET', `/tasks/${openedId}`)).body.data.external.assignee;
  expect(await read()).toBe('Ada Lovelace');
  issue(
    String(
      (await send(lead, 'GET', `/tasks/${openedId}`)).body.data.external.key,
    ),
    { assignee: { name: 'Grace Hopper' } },
  );
  await service(app).reconcile(new Date(Date.now() + 10 * 60_000));
  expect(await read()).toBe('Grace Hopper');
  // Left out, Linear is asked for no assignee.
  const nobody = await send(lead, 'POST', '/tasks', {
    title: 'Nobody yet',
    ownerId: lead.user.id,
    dueAt: null,
    externalRepo: 'OPS',
    externalPlatform: 'linear',
  });
  expect(created.at(-1)).not.toHaveProperty('assigneeId');
  expect(
    (await send(lead, 'GET', `/tasks/${String(nobody.body.data.id)}`)).body.data
      .external.assignee,
  ).toBeNull();
  // An assignee goes only with a new issue.
  const alone = await send(lead, 'POST', '/tasks', {
    title: 'Here only',
    ownerId: lead.user.id,
    dueAt: null,
    externalAssignee: 'user-ada',
  });
  expect(alone.status).toBe(400);
  expect(alone.body.error.reason).toBe('INVALID_INPUT');
});

test("the demo's Linear connection plays Linear with its made-up team, and reads nothing", async ({
  app,
  testApp,
}) => {
  const { lead, agent } = await world(testApp);
  const database = app.container.resolve(databaseManagerToken);
  await send(lead, 'DELETE', '/supportLinear');
  expect(
    await database.transaction((connection: any) =>
      service(app).createDemoConnection(connection),
    ),
  ).toBe('linear');
  expect((await send(lead, 'GET', '/supportLinear')).body.data).toMatchObject({
    demo: true,
    login: 'demo@nocobase.demo.example',
    defaultRepo: 'DEMO',
  });
  expect(
    (await send(agent, 'GET', '/taskExternalContainers?platform=linear')).body
      .data,
  ).toEqual([{ fullName: 'DEMO', name: 'NocoBase Demo', private: false }]);
  const opened = await send(lead, 'POST', '/tasks', {
    title: 'Export fails',
    ownerId: lead.user.id,
    dueAt: null,
    externalRepo: 'DEMO',
    externalPlatform: 'linear',
  });
  expect(opened.status).toBe(201);
  expect(opened.body.data.external).toMatchObject({
    platform: 'linear',
    key: 'DEMO-141',
  });
  expect(
    (
      await send(lead, 'POST', '/tasks', {
        title: 'Elsewhere',
        ownerId: lead.user.id,
        dueAt: null,
        externalRepo: 'ENG',
        externalPlatform: 'linear',
      })
    ).body.error.reason,
  ).toBe('LINEAR_NOT_FOUND');
});

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);

test('a new Linear issue takes the task’s files: uploaded to Linear and linked from there', async ({
  testApp,
}) => {
  const { lead } = await world(testApp);
  await send(lead, 'PUT', '/supportLinear', {
    token: GOOD_KEY,
    defaultRepo: 'ENG',
  });
  const form = new FormData();
  form.append('file', new File([PNG], 'shot.png', { type: 'image/png' }));
  const uploaded = (await (
    await lead.fetch('/supportFiles/uploadOne', {
      method: 'POST',
      headers: { origin: 'http://localhost' },
      body: form,
    })
  ).json()) as Body;
  const fileId = String(uploaded.data.record.id);
  const before = uploads.length;
  const made = await send(lead, 'POST', '/tasks', {
    title: 'Blank page',
    description: `Seen like this:\n\n![shot.png](attachment://${fileId})`,
    ownerId: lead.user.id,
    dueAt: null,
    fileIds: [fileId],
    externalRepo: 'ENG',
    externalPlatform: 'linear',
  });
  expect(made.status).toBe(201);
  expect(uploads.slice(before)).toEqual([
    { path: `/upload/${before + 1}`, size: PNG.byteLength, type: 'image/png' },
  ]);
  expect(String(created.at(-1)?.description)).toBe(
    `Seen like this:\n\n![shot.png](https://uploads.linear.test/${before + 1}/shot.png)`,
  );
  // Someone else's upload cannot go: nothing is opened.
  const opened = created.length;
  expect(
    (
      await send(lead, 'POST', '/tasks', {
        title: 'Again',
        description: `![shot.png](attachment://${fileId})`,
        ownerId: lead.user.id,
        dueAt: null,
        fileIds: [fileId],
        externalRepo: 'ENG',
        externalPlatform: 'linear',
      })
    ).body.error.reason,
  ).toBe('FILE_NOT_ATTACHABLE');
  expect(created.length).toBe(opened);
});
