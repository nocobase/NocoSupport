import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect } from 'vitest';

import { supportStudioToken } from '../../server/providers/support-studio.js';
import { parseStudioRef } from '@nocobase/app-plugin-nocobase-studio/server';
import { createStandaloneServer } from '../../server/standalone.js';

// NocoBase Studio is played by a local server under its application path, so the gateway's real requests are what is
// tested: `x-api-key`, the session route for who the key is, projects, issues, and uploads.
const KEY = 'studio-api-key';
const OWNER = 'pm@nocobase.example';
const SERVICE_KEY = 'studio-service-key';
const PORT = 51000 + Math.floor(Math.random() * 9000);
const SERVER = `http://127.0.0.1:${PORT}/main`;

interface Issue {
  id: string;
  identifier: string;
  title: string;
  description: string | null;
  statusKey: string;
  projectId: string;
  updatedAt: string;
}

// Studio's people; a test adds the support lead whose task it opens an issue for.
const MEMBERS: { userId: string; name: string; email: string | null }[] = [
  { userId: 'u-ann', name: 'Ann', email: 'ann@nocobase.example' },
];

const PROJECTS = [
  { id: '390957186940928', name: 'NocoBase 3', visibility: 'public' },
  { id: '391140341710848', name: 'NocoCRM', visibility: 'private' },
];

let studio: Server;
const issues = new Map<string, Issue>();
const created: Record<string, any>[] = [];
const uploads: { name: string; type: string }[] = [];
let ids = 397_000_000_000_000;
let numbers = 1400;
let clock = Date.parse('2026-11-11T00:00:00Z');
const tick = () => new Date((clock += 60_000)).toISOString();

function issue(identifier: string, values: Partial<Issue> = {}): Issue {
  const existing = [...issues.values()].find(
    (one) => one.identifier === identifier,
  );
  const value: Issue = {
    id: existing?.id ?? String(++ids),
    identifier,
    title: `Issue ${identifier}`,
    description: `Body ${identifier}`,
    statusKey: 'backlog',
    projectId: PROJECTS[0]!.id,
    updatedAt: tick(),
    ...values,
  };
  issues.set(value.id, value);
  return value;
}

const find = (idOrIdentifier: string): Issue | undefined =>
  issues.get(idOrIdentifier) ??
  [...issues.values()].find(
    (one) => one.identifier === idOrIdentifier.toUpperCase(),
  );

beforeAll(async () => {
  studio = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const raw = Buffer.concat(chunks).toString('latin1');
      const send = (status: number, value?: unknown) => {
        response.statusCode = status;
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(value ?? null));
      };
      const url = new URL(request.url ?? '/', SERVER);
      const path = url.pathname.replace(/^\/main\/api/u, '');
      const keyed = request.headers['x-api-key'] === KEY;
      // Better Auth answers a request with no session (a key it does not know) with `null`.
      if (path === '/auth/get-session') {
        // An organization key is a service account's, whose address is made up on Studio's reserved domain.
        if (request.headers['x-api-key'] === SERVICE_KEY) {
          send(200, {
            session: {},
            user: {
              email: `${randomUUID()}@service.invalid`,
              name: 'NocoSupport bot',
            },
          });
          return;
        }
        send(200, keyed ? { session: {}, user: { email: OWNER } } : null);
        return;
      }
      const service = request.headers['x-api-key'] === SERVICE_KEY;
      if (!keyed && !service) {
        send(401, { error: { reason: 'UNAUTHENTICATED' } });
        return;
      }
      if (path === '/projects/members') {
        send(200, { data: MEMBERS, meta: { total: MEMBERS.length } });
        return;
      }
      if (path === '/projects/attachments' && request.method === 'POST') {
        const name = /filename="([^"]+)"/u.exec(raw)?.[1] ?? '';
        const type = /Content-Type: ([^\r\n]+)/u.exec(raw)?.[1] ?? '';
        uploads.push({ name, type });
        const id = `a-${uploads.length}`;
        send(201, {
          data: {
            id,
            contentUrl: `/main/api/projects/attachments/${id}/content`,
          },
        });
        return;
      }
      if (path === '/projects/issues' && request.method === 'POST') {
        const body = JSON.parse(raw) as Record<string, any>;
        created.push(body);
        // A service account owns nothing: an issue it opens names a person, as Studio requires.
        if (service && !body.ownerUserId) {
          send(400, {
            error: {
              reason: 'OWNER_REQUIRED',
              message:
                'An API key owns no issues: name the person who owns this one.',
            },
          });
          return;
        }
        if (!PROJECTS.some((project) => project.id === body.projectId)) {
          send(404, { error: { reason: 'NOT_FOUND' } });
          return;
        }
        const made = issue(`PM-${++numbers}`, {
          title: String(body.title),
          description: body.description ?? null,
          projectId: String(body.projectId),
        });
        send(201, { data: made });
        return;
      }
      const one = /^\/projects\/issues\/([^/]+)$/u.exec(path);
      if (one) {
        const found = find(decodeURIComponent(one[1]!));
        if (found) send(200, { data: found });
        else send(404, { error: { reason: 'NOT_FOUND' } });
        return;
      }
      if (path === '/projects') {
        send(200, { data: PROJECTS });
        return;
      }
      const project = /^\/projects\/([^/]+)$/u.exec(path);
      if (project) {
        const found = PROJECTS.find((item) => item.id === project[1]);
        if (found) send(200, { data: found });
        else send(404, { error: { reason: 'NOT_FOUND' } });
        return;
      }
      send(404);
    });
  });
  await new Promise<void>((resolve) => {
    studio.listen(PORT, '127.0.0.1', resolve);
  });
});
afterAll(async () => {
  studio.closeAllConnections();
  await new Promise((resolve) => studio.close(resolve));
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
  const username = `studio${++people}`;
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

const connect = (lead: Session) =>
  send(lead, 'PUT', '/supportStudio', {
    server: SERVER,
    key: KEY,
  });

test('reads a Studio issue’s page under any of its routes, or PM-12, with the server it is on', () => {
  expect(parseStudioRef('pm-12')).toEqual({ key: 'PM-12' });
  for (const path of [
    'issues/PM-12',
    'my-issues/PM-12/activity',
    'projects/390957186940928/issues/PM-12',
  ])
    expect(
      parseStudioRef(`https://studio.example.com/main/${path}?tab=files`),
    ).toEqual({ key: 'PM-12', server: 'https://studio.example.com/main' });
  // By its id too, as Studio's own links sometimes are.
  expect(
    parseStudioRef('https://studio.example.com/main/issues/397067119755266'),
  ).toEqual({
    key: '397067119755266',
    server: 'https://studio.example.com/main',
  });
  // Not an issue: a fixed page, a list, another platform's link, which an id alone would not tell apart.
  expect(parseStudioRef('https://evil.test/a/b/issues/1')).toBe(null);
  expect(parseStudioRef('https://studio.example.com/main/issues/new')).toBe(
    null,
  );
  expect(parseStudioRef('https://studio.example.com/main/issues')).toBe(null);
  expect(parseStudioRef('noco/app#12')).toBe(null);
});

test('settings check the key with Studio, and only supervisors reach them', async ({
  testApp,
}) => {
  const { lead, agent } = await world(testApp);
  expect(
    (
      await send(lead, 'PUT', '/supportStudio', {
        server: SERVER,
        key: 'wrong',
      })
    ).body.error.reason,
  ).toBe('STUDIO_CREDENTIALS_REFUSED');
  const saved = await send(lead, 'PUT', '/supportStudio', {
    server: `${SERVER}/`,
    key: KEY,
  });
  expect(saved.status).toBe(200);
  expect(saved.body.data).toMatchObject({
    configured: true,
    server: SERVER,
    login: OWNER,
    demo: false,
  });
  expect(JSON.stringify(saved.body)).not.toContain(KEY);
  // Saving again without the key keeps it.
  expect(
    (await send(lead, 'PUT', '/supportStudio', {})).body.data,
  ).toMatchObject({ configured: true, server: SERVER });
  // A server is an address and nothing more: a query or fragment could cut off the API path the key is sent to.
  for (const server of [`${SERVER}/api/healthz#`, `${SERVER}?`]) {
    expect((await send(lead, 'PUT', '/supportStudio', { server })).status).toBe(
      400,
    );
    expect(
      (await send(lead, 'POST', '/supportStudio/members', { server, key: KEY }))
        .status,
    ).toBe(400);
  }
  // The saved key was given for this server: another server needs it typed again, and nothing is saved without it.
  const moved = await send(lead, 'PUT', '/supportStudio', {
    server: 'http://127.0.0.2:9/main',
  });
  expect(moved.status).toBe(400);
  expect(moved.body.error.fieldViolations).toContainEqual(
    expect.objectContaining({ field: 'key' }),
  );
  expect((await send(lead, 'GET', '/supportStudio')).body.data.server).toBe(
    SERVER,
  );
  expect((await send(agent, 'GET', '/supportStudio')).status).toBe(403);
  expect(
    (await send(agent, 'GET', '/taskExternalPlatforms')).body.data,
  ).toContainEqual({ platform: 'studio' });
  // A service account's key is named by the account, its made-up address being no one's (its projects are not
  // played here, so none is asked for).
  expect(
    (
      await send(lead, 'PUT', '/supportStudio', {
        key: SERVICE_KEY,
      })
    ).body.data,
  ).toMatchObject({ login: 'NocoSupport bot' });
});

test('a task follows a Studio issue, opens one with its files, and is done when the issue is done or cancelled', async ({
  app,
  testApp,
}) => {
  const { lead } = await world(testApp);
  await connect(lead);
  const followed = issue('PM-12', { title: 'Export times out' });
  const made = await send(lead, 'POST', '/tasks', {
    ownerId: lead.user.id,
    dueAt: null,
    externalUrl: `${SERVER}/my-issues/PM-12`,
    externalPlatform: 'studio',
  });
  expect(made.status).toBe(201);
  expect(made.body.data).toMatchObject({
    title: 'Export times out',
    description: 'Body PM-12',
    status: 'todo',
    external: {
      platform: 'studio',
      key: 'PM-12',
      url: `${SERVER}/issues/PM-12`,
    },
  });
  const taskId = String(made.body.data.id);
  // A link on another server is not this connection's.
  expect(
    (
      await send(lead, 'POST', '/tasks', {
        ownerId: lead.user.id,
        dueAt: null,
        externalUrl: 'https://elsewhere.example.com/main/issues/PM-12',
        externalPlatform: 'studio',
      })
    ).body.error.reason,
  ).toBe('STUDIO_NOT_FOUND');

  // A new issue in a project, the task's file going up first and its link in the description pointing there.
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]);
  const form = new FormData();
  form.append('file', new File([PNG], 'shot.png', { type: 'image/png' }));
  const fileId = String(
    (
      (await (
        await lead.fetch('/supportFiles/uploadOne', {
          method: 'POST',
          headers: { origin: 'http://localhost' },
          body: form,
        })
      ).json()) as Body
    ).data.record.id,
  );
  const opened = await send(lead, 'POST', '/tasks', {
    title: 'Blank page',
    description: `Seen like this:\n\n![shot.png](attachment://${fileId})`,
    ownerId: lead.user.id,
    dueAt: null,
    fileIds: [fileId],
    externalRepo: PROJECTS[1]!.id,
    externalPlatform: 'studio',
  });
  expect(opened.status).toBe(201);
  expect(opened.body.data.external).toMatchObject({
    platform: 'studio',
    key: `PM-${numbers}`,
  });
  expect(uploads.at(-1)).toEqual({ name: 'shot.png', type: 'image/png' });
  expect(created.at(-1)).toEqual({
    projectId: PROJECTS[1]!.id,
    title: 'Blank page',
    description: `Seen like this:\n\n![shot.png](http://127.0.0.1:${PORT}/main/api/projects/attachments/a-${uploads.length}/content)`,
    attachmentIds: [`a-${uploads.length}`],
  });

  // Done on Studio: the task completes as it is read again, here as it is opened.
  const database = app.container.resolve(databaseManagerToken).connection();
  const stale = () =>
    database.query
      .updateTable('issueLinks')
      .set({ syncedAt: new Date(Date.now() - 60_000) })
      .where('subjectId', '=', taskId)
      .execute();
  issues.set(followed.id, {
    ...followed,
    statusKey: 'done',
    updatedAt: tick(),
  });
  await stale();
  expect(
    (await send(lead, 'POST', `/tasks/${taskId}/externalRefresh`)).body.data
      .status,
  ).toBe('done');
  // Cancelled is finished too: a task following a cancelled issue is done.
  const cancelled = issue('PM-13', { statusKey: 'cancelled' });
  const second = await send(lead, 'POST', '/tasks', {
    ownerId: lead.user.id,
    dueAt: null,
    externalUrl: cancelled.identifier,
    externalPlatform: 'studio',
  });
  expect(second.body.data.status).toBe('done');

  // Deleted on Studio: the task says it cannot read its issue.
  issues.delete(followed.id);
  await stale();
  const lost = await send(lead, 'POST', `/tasks/${taskId}/externalRefresh`);
  expect(lost.body.data.external).toMatchObject({
    syncStatus: 'failed',
  });
  expect(
    await app.container.resolve(supportStudioToken).record(),
  ).toMatchObject({
    settings: { server: SERVER },
    identity: { login: OWNER },
  });
});

test('a new issue made with a service account’s key is owned by the task owner’s person on Studio, else the default owner', async ({
  testApp,
}) => {
  const { lead } = await world(testApp);
  // The lead has an account on Studio too, under the same email.
  MEMBERS.push({ userId: 'u-lead', name: 'Lead', email: lead.user.email });
  // The service account's key: the people are listed to pick the default owner from.
  const saved = await send(lead, 'PUT', '/supportStudio', {
    server: SERVER,
    key: SERVICE_KEY,
  });
  expect(saved.body.data).toMatchObject({ defaultOwner: null });
  expect(
    (await send(lead, 'POST', '/supportStudio/members', {})).body.data,
  ).toEqual([
    { id: 'u-ann', name: 'Ann', email: 'ann@nocobase.example' },
    { id: 'u-lead', name: 'Lead', email: lead.user.email },
  ]);
  const open = (ownerId: string) =>
    send(lead, 'POST', '/tasks', {
      title: 'Owned on Studio',
      ownerId,
      dueAt: null,
      externalRepo: PROJECTS[0]!.id,
      externalPlatform: 'studio',
    });
  // The task's owner has a Studio account with the same email: that person owns the issue.
  const mine = await open(lead.user.id);
  expect(mine.status).toBe(201);
  expect(created.at(-1)).toMatchObject({ ownerUserId: 'u-lead' });
  // Nobody there with the email, and no default: Studio refuses, and the refusal says why.
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const unmatched = await open(admin.user.id);
  expect(unmatched.body.error.reason).toBe('STUDIO_OWNER_REQUIRED');
  // With a default owner, that person owns it.
  expect(
    (
      await send(lead, 'PUT', '/supportStudio', {
        defaultOwner: 'u-nobody',
      })
    ).body.error.reason,
  ).toBe('STUDIO_OWNER_NOT_FOUND');
  expect(
    (
      await send(lead, 'PUT', '/supportStudio', {
        defaultOwner: 'u-ann',
      })
    ).body.data,
  ).toMatchObject({ defaultOwner: 'u-ann' });
  expect((await open(admin.user.id)).status).toBe(201);
  expect(created.at(-1)).toMatchObject({ ownerUserId: 'u-ann' });

  // Someone picked on the form owns it instead, whoever owns the task here.
  expect(
    (
      await send(
        lead,
        'GET',
        `/taskExternalAssignees?platform=studio&repo=${PROJECTS[0]!.id}`,
      )
    ).body.data,
  ).toEqual([
    { id: 'u-ann', name: 'Ann', detail: 'ann@nocobase.example' },
    { id: 'u-lead', name: 'Lead', detail: lead.user.email },
  ]);
  // The admin's task would go to the default owner, Ann; the lead is picked.
  const picked = await send(lead, 'POST', '/tasks', {
    title: 'Given to the lead',
    ownerId: admin.user.id,
    dueAt: null,
    externalRepo: PROJECTS[0]!.id,
    externalPlatform: 'studio',
    externalAssignee: 'u-lead',
  });
  expect(picked.status).toBe(201);
  expect(created.at(-1)).toMatchObject({ ownerUserId: 'u-lead' });
});
