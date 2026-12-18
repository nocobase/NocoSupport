import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect, vi } from 'vitest';

import { supportAgentsToken } from '../../server/providers/support-agents.js';
import {
  provisionSkills,
  evaluatedVersion,
  readSkill,
  readSkills,
  shippedVersion,
  SHIPPED_SKILLS,
} from '../../server/providers/support-agents/skills.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import { FakeModel } from './fixtures/fake-model.js';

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

  // Unedited, a skill runs as shipped: what was recorded from the shipped skill is as of the library's version.
  expect(await shippedVersion('ticket-triage', { library, connection })).toBe(
    (await readSkill('ticket-triage', { library, connection })).version,
  );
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
  // Edited, it no longer runs as shipped, so nothing is taken as of its version.
  expect(
    await shippedVersion('ticket-triage', { library, connection }),
  ).toBeNull();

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
      // So is the look for the same problem, which every new ticket would otherwise queue.
      grouping: 'off',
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

test('a skill that writes to a customer is read with the rules for writing to one, which people edit in one place', async ({
  app,
}) => {
  const library = app.container.resolve(agentsToken).skills;
  const connection = app.container.resolve(databaseManagerToken).connection();
  const voice = await readSkill('customer-voice', { library, connection });
  expect(voice.text).toContain('What stays inside the team');
  // Each keeps its own version, and ends with the shared rules.
  for (const slug of ['reply-draft', 'auto-reply']) {
    const own = (await library.get((await rowOf(app, slug))!.skillId)).version;
    const read = await readSkill(slug, { library, connection });
    expect(read.version).toBe(`v${own}`);
    // An evaluation records both versions, so a change to the shared rules shows in it.
    expect(evaluatedVersion(read)).toBe(`v${own}+${voice.version}`);
    expect(read.text.endsWith(voice.text)).toBe(true);
    expect(read.text.length).toBeGreaterThan(voice.text.length);
  }
  // What the team reads for itself has none of them.
  expect(
    (await readSkill('ticket-triage', { library, connection })).text,
  ).not.toContain('What stays inside the team');

  // Edited once, every reply to a customer follows it.
  const row = (await rowOf(app, 'customer-voice'))!;
  const current = await library.get(row.skillId);
  await library.save(row.skillId, null, {
    content: rewritten(current.content, 'Always sign as the support team.'),
    files: [],
    expectedRevision: current.version,
  });
  for (const slug of ['reply-draft', 'auto-reply'])
    expect(
      (await readSkill(slug, { library, connection })).text.endsWith(
        'Always sign as the support team.',
      ),
    ).toBe(true);
});

test('a later release brings up a skill nobody edited, and leaves an edited or deleted one as people left it', async ({
  app,
}) => {
  const library = app.container.resolve(agentsToken).skills;
  const connection = app.container.resolve(databaseManagerToken).connection();
  const warnings: unknown[] = [];
  const warn = (message: string) => warnings.push(message);

  // Unedited: what is in the library is what an earlier release put there.
  const skill = (await rowOf(app, 'ticket-brief'))!;
  const before = await library.get(skill.skillId);
  const older = rewritten(before.content, 'An earlier release’s method.');
  await library.save(skill.skillId, null, {
    content: older,
    files: [],
    expectedRevision: before.version,
  });
  await connection.query
    .updateTable('supportAgentSkills')
    .set({ shippedHash: sha256(older) })
    .where('slug', '=', 'ticket-brief')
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
  const insight = (await rowOf(app, 'weekly-insight'))!;
  await library.remove(insight.skillId);

  await provisionSkills(library, connection, warn);

  expect(warnings).toEqual([]);
  const shippedText = await shippedOf('ticket-brief');
  expect((await library.get(skill.skillId)).content).toBe(shippedText);
  expect((await rowOf(app, 'ticket-brief'))?.shippedHash).toBe(
    sha256(shippedText),
  );
  expect((await library.get(draft.skillId)).content).toBe(edited);
  expect(
    (await library.list()).some((skill) => skill.slug === 'weekly-insight'),
  ).toBe(false);
  // A deleted skill's capability follows what shipped.
  const fallback = await readSkill('weekly-insight', { library, connection });
  expect(fallback.version).toBe(
    sha256(await shippedOf('weekly-insight')).slice(0, 12),
  );
});

test('a skill this application no longer ships leaves the library, with its record; another of the same name that was never ours stays', async ({
  app,
}) => {
  const library = app.container.resolve(agentsToken).skills;
  const connection = app.container.resolve(databaseManagerToken).connection();
  const warnings: unknown[] = [];
  const warn = (message: string) => warnings.push(message);
  const retired = (content: string) =>
    connection.query
      .insertInto('supportAgentSkills')
      .values({
        slug: 'ticket-summary',
        skillId: content,
        shippedHash: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
  const inLibrary = async () =>
    (await library.list()).some((skill) => skill.slug === 'ticket-summary');
  const markdown =
    '---\nname: ticket-summary\ndescription: Summarise a ticket for the team.\n---\n\n# Ticket summary\n\nSay what it is about.\n';

  // As an earlier release left it: in the library, edited by someone since, and recorded as ours.
  const ours = await library.create(null, { content: markdown });
  await retired(ours.id);
  await connection.query
    .updateTable('supportAgentSkills')
    .set({ shippedHash: sha256('what an earlier release shipped') })
    .where('slug', '=', 'ticket-summary')
    .execute();
  expect(await inLibrary()).toBe(true);

  await provisionSkills(library, connection, warn);
  expect(warnings).toEqual([]);
  expect(await inLibrary()).toBe(false);
  expect(await rowOf(app, 'ticket-summary')).toBeUndefined();
  // Starting again finds nothing of it and changes nothing.
  await provisionSkills(library, connection, warn);
  expect(warnings).toEqual([]);

  // Somebody's own under that name, which this application only found there: its record goes, the skill stays.
  const theirs = await library.create(null, { content: markdown });
  await retired(theirs.id);
  await provisionSkills(library, connection, warn);
  expect(warnings).toEqual([]);
  expect(await rowOf(app, 'ticket-summary')).toBeUndefined();
  expect((await library.get(theirs.id)).content).toBe(markdown);
  await library.remove(theirs.id);

  // Already deleted by an administrator: only the record is left to clear.
  await retired('no-such-skill');
  await connection.query
    .updateTable('supportAgentSkills')
    .set({ shippedHash: sha256(markdown) })
    .where('slug', '=', 'ticket-summary')
    .execute();
  await provisionSkills(library, connection, warn);
  expect(warnings).toEqual([]);
  expect(await rowOf(app, 'ticket-summary')).toBeUndefined();
});

test('a skill that changed its name is renamed where it is in the library, keeping its versions and what people changed', async ({
  app,
}) => {
  const library = app.container.resolve(agentsToken).skills;
  const connection = app.container.resolve(databaseManagerToken).connection();
  const warnings: unknown[] = [];
  const warn = (message: string) => warnings.push(message);
  const slugOf = async (id: string) =>
    (await library.list()).find((skill) => skill.id === id)?.slug;
  /** Puts the library back to an earlier release: the skill under its old name, as that release shipped it. */
  const asBefore = async (content: string, shippedHash: string) => {
    const row = (await rowOf(app, 'ticket-brief'))!;
    const current = await library.get(row.skillId);
    await library.save(row.skillId, null, {
      content,
      files: [],
      expectedRevision: current.version,
    });
    await connection.query
      .updateTable('supportAgentSkills')
      .set({ slug: 'next-step', shippedHash })
      .where('slug', '=', 'ticket-brief')
      .execute();
    return row.skillId as string;
  };
  const shippedText = await shippedOf('ticket-brief');
  const old = (body: string) =>
    `---\nname: next-step\ndescription: Say what to do next on a ticket.\n---\n\n# Next step\n\n${body}\n`;

  // Nobody edited it: it becomes what ships now, under the new name, as the same skill with its history.
  const unedited = old('An earlier release’s method.');
  const id = await asBefore(unedited, sha256(unedited));
  expect(await slugOf(id)).toBe('next-step');
  const versions = (await library.versions(id)).length;
  await provisionSkills(library, connection, warn);
  expect(warnings).toEqual([]);
  expect(await slugOf(id)).toBe('ticket-brief');
  expect((await library.get(id)).content).toBe(shippedText);
  expect((await library.versions(id)).length).toBe(versions + 1);
  expect(await rowOf(app, 'next-step')).toBeUndefined();
  expect(await rowOf(app, 'ticket-brief')).toMatchObject({
    skillId: id,
    shippedHash: sha256(shippedText),
  });
  // One skill, not a second beside it; a run follows it under its new name.
  expect(
    (await library.list()).filter((skill) =>
      ['next-step', 'ticket-brief'].includes(skill.slug),
    ),
  ).toHaveLength(1);
  expect(
    (await readSkill('ticket-brief', { library, connection })).version,
  ).toBe(`v${(await library.get(id)).version}`);

  // Somebody edited it: their text stays, only its name changes, and later releases still leave it theirs.
  const edited = old('Our own way of saying what comes next.');
  await asBefore(edited, sha256('what an earlier release shipped'));
  await provisionSkills(library, connection, warn);
  expect(warnings).toEqual([]);
  expect(await slugOf(id)).toBe('ticket-brief');
  const kept = (await library.get(id)).content;
  expect(kept).toContain('name: ticket-brief');
  expect(kept).toContain('Our own way of saying what comes next.');
  expect(await rowOf(app, 'ticket-brief')).toMatchObject({
    skillId: id,
    shippedHash: sha256('what an earlier release shipped'),
  });
  await provisionSkills(library, connection, warn);
  expect((await library.get(id)).content).toBe(kept);

  // Back to what ships, for the tests after this one.
  const now = await library.get(id);
  await library.save(id, null, {
    content: shippedText,
    files: [],
    expectedRevision: now.version,
  });
  await connection.query
    .updateTable('supportAgentSkills')
    .set({ shippedHash: sha256(shippedText) })
    .where('slug', '=', 'ticket-brief')
    .execute();
});

test('the Agent settings are told where each skill is in the library, and only whoever may read them', async ({
  app,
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
  const places = listed.body.data as {
    slug: string;
    skillId: string;
    name: string;
  }[];
  // Each id is the library's own for that skill, so a link built from it opens the skill, and each name is the one
  // the library shows it under, so the page says what the link opens.
  const skills = app.container.resolve(agentsToken).skills;
  const library = await skills.list();
  expect(places.length).toBeGreaterThan(0);
  for (const { slug, skillId, name } of places) {
    const item = library.find((entry) => entry.id === skillId);
    expect(item?.slug).toBe(slug);
    expect(name).toBe(item?.name);
    expect(name).not.toBe('');
  }
  // Every shipped skill still in the library is listed, and one deleted there is not: its link would open nothing.
  const kept: string[] = [];
  for (const slug of SHIPPED_SKILLS) {
    const row = await rowOf(app, slug);
    if (library.some((item) => item.id === row?.skillId)) kept.push(slug);
  }
  expect(places.map(({ slug }) => slug).sort()).toEqual(kept.sort());
  const gone = places[0];
  await skills.remove(gone.skillId);
  const after = (await send(lead, 'GET', '/supportAgentSkills')).body.data as {
    slug: string;
  }[];
  expect(after.map(({ slug }) => slug)).not.toContain(gone.slug);
  expect(after.length).toBe(places.length - 1);
});

test('skills read together read as each would alone, through edits and deletion', async ({
  app,
}) => {
  const library = app.container.resolve(agentsToken).skills;
  const connection = app.container.resolve(databaseManagerToken).connection();
  const from = { library, connection };
  const names = [...SHIPPED_SKILLS];
  const alike = async () => {
    const together = await readSkills(names, from);
    for (const name of names)
      expect(together.get(name)).toEqual(await readSkill(name, from));
  };
  await alike();

  // An edit of a skill read before, and of the rules a customer-facing one is read with, shows at once.
  for (const slug of ['ticket-triage', 'customer-voice']) {
    const row = (await rowOf(app, slug))!;
    const current = await library.get(row.skillId);
    await library.save(row.skillId, null, {
      content: rewritten(current.content, `Edited ${slug}.`),
      files: [],
      expectedRevision: current.version,
    });
  }
  await alike();
  expect(
    (await readSkills(['reply-draft'], from)).get('reply-draft')?.text,
  ).toMatch(/Edited customer-voice\.$/u);

  // However many are asked for, read before or not: one query, and none through the library's reads one at a time.
  let queries = 0;
  const counted = {
    library: {
      ...library,
      get: vi.fn(library.get),
      list: vi.fn(library.list),
    },
    connection: new Proxy(connection, {
      get: (target, key) =>
        key === 'query'
          ? new Proxy(target.query, {
              get: (query, name) =>
                name === 'selectFrom'
                  ? (...args: unknown[]) => {
                      queries++;
                      return (query.selectFrom as (...a: unknown[]) => unknown)(
                        ...args,
                      );
                    }
                  : Reflect.get(query, name),
            })
          : Reflect.get(target, key),
    }),
  } as typeof from;
  expect(await readSkills(names, counted)).toEqual(
    await readSkills(names, from),
  );
  expect(queries).toBe(1);
  expect(counted.library!.get).not.toHaveBeenCalled();
  expect(counted.library!.list).not.toHaveBeenCalled();

  // Should the skill tables not be read together, each is read through the library, alike.
  const unjoined = {
    library,
    connection: new Proxy(connection, {
      get: (target, key) =>
        key === 'query'
          ? new Proxy(target.query, {
              get: (query, name) =>
                name === 'selectFrom'
                  ? (table: string) => {
                      if (table.includes(' as ')) throw new Error('No join');
                      return query.selectFrom(table as never);
                    }
                  : Reflect.get(query, name),
            })
          : Reflect.get(target, key),
    }),
  } as typeof from;
  expect(await readSkills(names, unjoined)).toEqual(
    await readSkills(names, from),
  );

  // Deleted from the library, it is read as shipped.
  await library.remove((await rowOf(app, 'ticket-triage'))!.skillId);
  await alike();
  expect(
    (await readSkills(['ticket-triage'], from)).get('ticket-triage')?.text,
  ).not.toContain('Edited ticket-triage.');
});
