import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect } from 'vitest';

import { supportAgentsToken } from '../../server/providers/support-agents.js';
import {
  provisionSkills,
  readSkill,
  SHIPPED_SKILLS,
} from '../../server/providers/support-agents/skills.js';
import { createStandaloneServer } from '../../server/standalone.js';
import { FakeModel } from './fixtures/fake-model.js';

const test = createAppTest({
  createServer: createStandaloneServer,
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
  },
});

type TestApp = Parameters<typeof signIn>[0];
type Session = Awaited<ReturnType<typeof signIn>>;
type Body = Record<string, any>;

const model = new FakeModel();
beforeAll(() => model.start());
afterAll(() => model.stop());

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

let people = 0;
async function person(
  testApp: TestApp,
  admin: Session,
  sets: string[],
): Promise<Session> {
  const username = `skills${++people}`;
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

const sha256 = (text: string) =>
  createHash('sha256').update(text).digest('hex');
const shippedOf = (slug: string) =>
  readFile(
    new URL(`../../ai/skills/${slug}/SKILL.md`, import.meta.url),
    'utf8',
  );

/** A skill's markdown with the same front matter and another body. */
const rewritten = (markdown: string, body: string) =>
  markdown.replace(
    /(^---\r?\n[\s\S]*?\r?\n---\r?\n)[\s\S]*$/u,
    `$1\n${body}\n`,
  );

const rowOf = (app: any, slug: string): Promise<Body | undefined> =>
  app.container
    .resolve(databaseManagerToken)
    .connection()
    .query.selectFrom('supportAgentSkills')
    .selectAll()
    .where('slug', '=', slug)
    .executeTakeFirst();

/** Past any retry's wait. */
const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);

test('the shipped skills are in the library from the start, and a run follows the library’s version as people edit it', async ({
  app,
  testApp,
}) => {
  const library = app.container.resolve(agentsToken).skills;
  const connection = app.container.resolve(databaseManagerToken).connection();
  const listed = await library.list();
  for (const slug of SHIPPED_SKILLS) {
    const row = await rowOf(app, slug);
    const skill = listed.find((item) => item.id === row?.skillId);
    expect(skill?.slug).toBe(slug);
    const shipped = await shippedOf(slug);
    expect((await library.get(skill!.id)).content).toBe(shipped);
    expect(row?.shippedHash).toBe(sha256(shipped));
  }

  // Someone edits triage's method: the next run follows it, and records which version it was.
  const row = (await rowOf(app, 'ticket-triage'))!;
  const current = await library.get(row.skillId);
  await library.save(row.skillId, null, {
    content: rewritten(current.content, 'Mark every invoice question as low.'),
    files: [],
    expectedRevision: current.version,
  });
  const read = await readSkill('ticket-triage', { library, connection });
  expect(read).toEqual({
    text: 'Mark every invoice question as low.',
    version: `v${current.version + 1}`,
  });

  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, ['support-supervisor']);
  const service = (
    await send(admin, 'POST', '/agents/services', {
      title: 'Fake skills',
      provider: 'openai-compatible',
      baseUrl: model.baseUrl,
      apiKey: 'test-key',
      models: [{ value: 'fake-chat', kind: 'chat' }],
    })
  ).body.data;
  const settings = await send(lead, 'GET', '/supportSettings/agent');
  await send(lead, 'PUT', '/supportSettings/agent', {
    version: settings.body.data.version,
    values: {
      enabled: true,
      model: { modelService: service.name, model: 'fake-chat' },
      // Its own tests: here the model answers only what each test asks of it.
      translate: 'off',
    },
  });
  const company = (
    await send(lead, 'POST', '/companies', {
      name: '技能测试公司',
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: '韩梅梅',
      companyId: company.id,
    })
  ).body.data;
  const ticket = await send(lead, 'POST', '/tickets', {
    title: '发票抬头要改',
    description: '上个月的发票抬头写错了。',
    companyId: company.id,
    contactId: contact.id,
    ownerId: lead.user.id,
  });
  expect(ticket.status).toBe(201);
  const ticketId = ticket.body.data.ticket?.id ?? ticket.body.data.id;
  model.answer = {
    text: JSON.stringify({ tagIds: [], priority: 'low', reason: '发票问题。' }),
  };
  model.requests.length = 0;
  await app.container.resolve(supportAgentsToken).drain(later(1));
  expect(JSON.stringify(model.requests[0]?.messages)).toContain(
    'Mark every invoice question as low.',
  );
  const run = await connection.query
    .selectFrom('supportAgentRuns')
    .selectAll()
    .where('ticketId', '=', ticketId)
    .where('capability', '=', 'triage')
    .executeTakeFirst();
  expect(run?.skillVersion).toBe(`v${current.version + 1}`);
});

test('a later release brings up a skill nobody edited, and leaves an edited or deleted one as people left it', async ({
  app,
}) => {
  const library = app.container.resolve(agentsToken).skills;
  const connection = app.container.resolve(databaseManagerToken).connection();
  const warnings: unknown[] = [];
  const warn = (message: string) => warnings.push(message);

  // Unedited: what is in the library is what an earlier release put there.
  const summary = (await rowOf(app, 'ticket-summary'))!;
  const before = await library.get(summary.skillId);
  const older = rewritten(before.content, 'An earlier release’s method.');
  await library.save(summary.skillId, null, {
    content: older,
    files: [],
    expectedRevision: before.version,
  });
  await connection.query
    .updateTable('supportAgentSkills')
    .set({ shippedHash: sha256(older) })
    .where('slug', '=', 'ticket-summary')
    .execute();

  // Edited: someone changed it from what an earlier release put there.
  const draft = (await rowOf(app, 'reply-draft'))!;
  const draftNow = await library.get(draft.skillId);
  const edited = rewritten(draftNow.content, 'Our own way of drafting.');
  await library.save(draft.skillId, null, {
    content: edited,
    files: [],
    expectedRevision: draftNow.version,
  });
  await connection.query
    .updateTable('supportAgentSkills')
    .set({ shippedHash: sha256('what an earlier release shipped') })
    .where('slug', '=', 'reply-draft')
    .execute();

  // Deleted: an administrator removed it from the library.
  const review = (await rowOf(app, 'reply-review'))!;
  await library.remove(review.skillId);

  await provisionSkills(library, connection, warn);

  expect(warnings).toEqual([]);
  const shippedSummary = await shippedOf('ticket-summary');
  expect((await library.get(summary.skillId)).content).toBe(shippedSummary);
  expect((await rowOf(app, 'ticket-summary'))?.shippedHash).toBe(
    sha256(shippedSummary),
  );
  expect((await library.get(draft.skillId)).content).toBe(edited);
  expect(
    (await library.list()).some((skill) => skill.slug === 'reply-review'),
  ).toBe(false);
  // A deleted skill's capability follows what shipped.
  const fallback = await readSkill('reply-review', { library, connection });
  expect(fallback.version).toBe(
    sha256(await shippedOf('reply-review')).slice(0, 12),
  );
});

test('the Agent settings name each capability’s skill, for those who may read them', async ({
  testApp,
  request,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, ['support-supervisor']);
  const agent = await person(testApp, admin, ['support-agent']);

  expect((await request('/supportAgentSkills')).status).toBe(401);
  expect((await send(agent, 'GET', '/supportAgentSkills')).status).toBe(403);
  const listed = await send(lead, 'GET', '/supportAgentSkills');
  expect(listed.status).toBe(200);
  expect(listed.body.data).toHaveLength(11);
  // Untouched by the tests before: as it was put there.
  expect(
    listed.body.data.find((row: Body) => row.capability === 'insight'),
  ).toMatchObject({
    slug: 'weekly-insight',
    skillId: expect.any(String),
    version: 1,
    edited: false,
  });
  expect(
    listed.body.data.find((row: Body) => row.capability === 'assistant'),
  ).toMatchObject({ slug: 'ticket-assistant', edited: false });
});
