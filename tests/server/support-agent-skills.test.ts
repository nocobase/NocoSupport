import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect, onTestFinished, vi } from 'vitest';

import manifest from '../../package.json' with { type: 'json' };
import { supportAgentsToken } from '../../server/providers/support-agents.js';
import {
  evaluatedVersion,
  readSkill,
  readSkills,
  shippedVersion,
  SHIPPED_SKILLS,
  shipSkills,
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

/** What a later release ships: the skills of this one, those named with another method. */
async function release(bodies: Record<string, string>): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'support-skills-'));
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  await cp(
    fileURLToPath(new URL('../../ai/skills', import.meta.url)),
    directory,
    { recursive: true },
  );
  for (const [slug, body] of Object.entries(bodies))
    await writeFile(
      join(directory, slug, 'SKILL.md'),
      rewritten(await shippedOf(slug), body),
    );
  return directory;
}

/** The library as a release before the plugin kept the shipped skills left it: ours by `supportAgentSkills` alone. */
const beforeThePlugin = (app: any, slug: string, set: Body) =>
  app.container.resolve(databaseManagerToken).transaction(async (db: any) => {
    await db.query
      .deleteFrom('agShippedSkills')
      .where('name', '=', slug)
      .execute();
    await db.query
      .updateTable('supportAgentSkills')
      .set(set)
      .where('slug', '=', slug)
      .execute();
  });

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
    // The library says where it is from, and that nobody changed it.
    expect(skill?.shipped).toMatchObject({
      app: { name: 'NocoSupport' },
      version: manifest.version,
      modified: false,
      update: null,
    });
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
  const from = { library, connection };
  const idOf = async (slug: string) => (await rowOf(app, slug))!.skillId;
  const [brief, draft, insight] = await Promise.all(
    ['ticket-brief', 'reply-draft', 'weekly-insight'].map(idOf),
  );
  // Edited: someone changed it. Deleted: an administrator removed it from the library.
  const draftNow = await library.get(draft);
  const edited = rewritten(draftNow.content, 'Our own way of drafting.');
  await library.save(draft, null, {
    content: edited,
    files: [],
    expectedRevision: draftNow.version,
  });
  await library.remove(insight);

  const directory = await release({
    'ticket-brief': 'A newer way of summing up.',
    'reply-draft': 'A newer way of drafting.',
    'weekly-insight': 'A newer way of looking back.',
  });
  const results = await shipSkills(library, connection, {
    version: '90.0.0',
    directory,
  });
  const outcome = (slug: string) =>
    results.find(({ name }) => name === slug)?.outcome;
  expect(outcome('ticket-brief')).toBe('updated');
  expect(outcome('reply-draft')).toBe('kept');
  expect(outcome('weekly-insight')).toBe('deleted');
  expect(outcome('group-brief')).toBe('unchanged');

  // The same skill with one more version, which a run follows.
  expect(await idOf('ticket-brief')).toBe(brief);
  expect((await readSkill('ticket-brief', from)).text).toBe(
    'A newer way of summing up.',
  );
  expect((await library.get(draft)).content).toBe(edited);
  // Whoever changed it is offered the newer one, to take or not.
  expect((await library.get(draft)).shipped).toMatchObject({
    modified: true,
    update: { version: '90.0.0' },
  });
  expect(
    (await library.list()).some((skill) => skill.slug === 'weekly-insight'),
  ).toBe(false);
  // A deleted skill's capability follows what shipped.
  expect((await readSkill('weekly-insight', from)).version).toBe(
    sha256(await shippedOf('weekly-insight')).slice(0, 12),
  );

  // An instance of the older release starting again undoes none of it.
  const older = await shipSkills(library, connection);
  expect(new Set(older.map((result) => result.outcome))).toEqual(
    new Set(['skipped']),
  );
  expect((await readSkill('ticket-brief', from)).text).toBe(
    'A newer way of summing up.',
  );
});

test('skills an earlier release put in the library itself are taken over where they are, under the name they have now', async ({
  app,
}) => {
  const library = app.container.resolve(agentsToken).skills;
  const connection = app.container.resolve(databaseManagerToken).connection();
  const admin = await connection.query
    .selectFrom('user')
    .select('id')
    .executeTakeFirstOrThrow();
  const from = { library, connection };
  const save = async (id: string, content: string, by: string | null) =>
    library.save(id, by, {
      content,
      files: [],
      expectedRevision: (await library.get(id)).version,
    });
  const old = (name: string, body: string) =>
    `---\nname: ${name}\ndescription: As an earlier release had it.\n---\n\n${body}\n`;
  const names = [
    'ticket-triage',
    'ticket-grouping',
    'ticket-brief',
    'translation',
  ];
  const ids = Object.fromEntries(
    await Promise.all(
      names.map(async (name) => [name, (await rowOf(app, name))!.skillId]),
    ),
  ) as Record<string, string>;

  // Nobody edited it, somebody did, and the same two under the names they had then.
  await save(ids['ticket-triage'], old('ticket-triage', 'Old triage.'), null);
  await save(ids['ticket-grouping'], old('ticket-grouping', 'Old.'), null);
  await save(
    ids['ticket-grouping'],
    old('ticket-grouping', 'Our own grouping.'),
    String(admin.id),
  );
  await save(ids['ticket-brief'], old('next-step', 'Old next step.'), null);
  await save(ids.translation, old('message-translation', 'Old.'), null);
  await save(
    ids.translation,
    old('message-translation', 'Our own translation.'),
    String(admin.id),
  );
  const shippedHash = sha256('what that release shipped');
  for (const [name, slug] of [
    ['ticket-triage', 'ticket-triage'],
    ['ticket-grouping', 'ticket-grouping'],
    ['ticket-brief', 'next-step'],
    ['translation', 'message-translation'],
  ])
    await beforeThePlugin(app, name, { slug, shippedHash });
  // Somebody's own under a shipped name, which that release only found there.
  const theirs = (await rowOf(app, 'group-brief'))!.skillId;
  await save(theirs, old('group-brief', 'Entirely theirs.'), String(admin.id));
  await beforeThePlugin(app, 'group-brief', { shippedHash: null });

  const results = await shipSkills(library, connection, { version: '91.0.0' });
  const outcome = (slug: string) =>
    results.find(({ name }) => name === slug)?.outcome;
  expect(outcome('ticket-triage')).toBe('updated');
  expect(outcome('ticket-brief')).toBe('updated');
  expect(outcome('ticket-grouping')).toBe('kept');
  expect(outcome('translation')).toBe('kept');
  expect(outcome('group-brief')).toBe('nameTaken');

  // Each is the skill it was, not a second one beside it.
  for (const name of names)
    expect((await rowOf(app, name))?.skillId).toBe(ids[name]);
  for (const name of ['next-step', 'message-translation'])
    expect(await rowOf(app, name)).toBeUndefined();
  for (const name of ['ticket-triage', 'ticket-brief']) {
    const now = await library.get(ids[name]);
    expect(now.slug).toBe(name);
    expect(now.content).toBe(await shippedOf(name));
  }
  // People's own words are what runs go on following.
  expect((await readSkill('ticket-grouping', from)).text).toBe(
    'Our own grouping.',
  );
  expect((await readSkill('translation', from)).text).toBe(
    'Our own translation.',
  );
  expect((await readSkill('group-brief', from)).text).toBe('Entirely theirs.');
  expect((await library.get(ids.translation)).shipped?.update).toMatchObject({
    version: '91.0.0',
  });

  // Starting again changes nothing.
  const versions = await library.list();
  await shipSkills(library, connection, { version: '91.0.0' });
  expect(await library.list()).toEqual(versions);

  // Taking the newer version offered also takes the name it has now.
  const offered = await library.get(ids.translation);
  await library.applyShippedUpdate(ids.translation, String(admin.id), {
    hash: offered.shipped!.update!.hash,
    expectedRevision: offered.version,
  });
  const taken = await library.get(ids.translation);
  expect(taken.slug).toBe('translation');
  expect(taken.content).toBe(await shippedOf('translation'));
  expect(taken.shipped).toMatchObject({ modified: false, update: null });
});

test('a skill this application no longer ships leaves the library with its record, and one somebody changed or made stays', async ({
  app,
}) => {
  const library = app.container.resolve(agentsToken).skills;
  const connection = app.container.resolve(databaseManagerToken).connection();
  const admin = await connection.query
    .selectFrom('user')
    .select('id')
    .executeTakeFirstOrThrow();
  const markdown = (name: string) =>
    `---\nname: ${name}\ndescription: Summarise a ticket for the team.\n---\n\nSay what it is about.\n`;
  const record = (slug: string, skillId: string, shippedHash: string | null) =>
    connection.query
      .insertInto('supportAgentSkills')
      .values({
        slug,
        skillId,
        shippedHash,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
  const hash = sha256('what an earlier release shipped');
  const unchanged = await library.create(null, {
    content: markdown('ticket-summary'),
  });
  await record('ticket-summary', unchanged.id, hash);
  const changed = await library.create(null, {
    content: markdown('follow-up'),
  });
  await library.save(changed.id, String(admin.id), {
    content: rewritten(markdown('follow-up'), 'Our own.'),
    files: [],
    expectedRevision: changed.version,
  });
  await record('follow-up', changed.id, hash);
  // Somebody's own, which that release only found there; and one deleted from the library already.
  const theirs = await library.create(String(admin.id), {
    content: markdown('reply-review'),
  });
  await record('reply-review', theirs.id, null);
  await record('reply-translation', 'no-such-skill', hash);

  await shipSkills(library, connection, { version: '92.0.0' });
  const left = (await library.list()).map((skill) => skill.id);
  expect(left).not.toContain(unchanged.id);
  expect(left).toContain(changed.id);
  expect(left).toContain(theirs.id);
  for (const slug of [
    'ticket-summary',
    'follow-up',
    'reply-review',
    'reply-translation',
  ])
    expect(await rowOf(app, slug)).toBeUndefined();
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
