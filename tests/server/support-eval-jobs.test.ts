import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { afterAll, beforeAll, beforeEach, expect, vi } from 'vitest';

import {
  EVAL_ROOT_DIR,
  evaluateSet,
  translationSet,
} from '../../server/providers/support-agents/eval-sets.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import { FakeModel } from './fixtures/fake-model.js';

// Evaluations started from the Evaluations page, on a model on this machine that speaks OpenAI's API: the real gateway
// and the real eval sets, without a key or a charge.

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

const model = new FakeModel();
beforeAll(() => model.start());
afterAll(() => model.stop());
beforeEach(() => {
  model.requests.length = 0;
  model.script.length = 0;
  model.answer = { text: '' };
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

let worlds = 0;

async function person(
  testApp: TestApp,
  admin: Session,
  username: string,
  sets: string[],
): Promise<Session> {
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

/** A supervisor, who may run evaluations; a reader, who may only read them; an agent, who may do neither. */
async function world(testApp: TestApp) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `evallead${n}`, [
    'support-supervisor',
  ]);
  const agent = await person(testApp, admin, `evalagent${n}`, [
    'support-agent',
  ]);
  const key = `eval-reader-${n}`;
  expect(
    (
      await send(admin, 'POST', '/authorization/permissionSets', {
        key,
        title: `Evaluation reader ${n}`,
        grants: [
          {
            resource: { type: 'resource', id: 'support.agent' },
            actions: [{ action: 'read' }],
          },
        ],
      })
    ).status,
  ).toBe(201);
  const reader = await person(testApp, admin, `evalreader${n}`, [key]);
  const service = (
    await send(admin, 'POST', '/agents/services', {
      title: `Fake ${n}`,
      provider: 'openai-compatible',
      baseUrl: model.baseUrl,
      apiKey: 'test-key',
      models: [{ value: 'fake-chat', kind: 'chat' }],
    })
  ).body.data;
  return {
    admin,
    lead,
    agent,
    reader,
    model: `${String(service.name)}/fake-chat`,
  };
}

const casesIn = async (file: string) =>
  (
    JSON.parse(
      await readFile(join(import.meta.dirname, '../../ai/evals', file), 'utf8'),
    ) as { cases: unknown[] }
  ).cases.length;

/** Holds the model's next answer until it is let go. */
function holdNext() {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  model.script.push({ text: '', hold });
  return release;
}

const jobsOf = async (session: Session) =>
  (await send(session, 'GET', '/supportEvalJobs')).body.data as Body[];

test('the sets, their cases and what is under way are read with Agent settings read; running one takes evaluate', async ({
  testApp,
  request,
}) => {
  const { lead, agent, reader } = await world(testApp);

  for (const [method, path] of [
    ['GET', '/supportEvalSets'],
    ['GET', '/supportEvalSets/group-brief'],
    ['GET', '/supportEvalJobs'],
    ['POST', '/supportEvalJobs'],
    ['POST', '/supportEvalJobs/group-brief/cancel'],
  ] as const) {
    expect((await request(path, { method })).status).toBe(401);
    expect(
      (await send(agent, method, path, method === 'POST' ? {} : undefined))
        .status,
    ).toBe(403);
  }

  const sets = await send(reader, 'GET', '/supportEvalSets');
  expect(sets.status).toBe(200);
  expect(sets.body.data.map((set: Body) => set.evalSet)).toEqual([
    'ticket-triage',
    'ticket-grouping',
    'group-brief',
    'ticket-investigation',
    'ticket-brief',
    'reply-draft',
    'auto-reply',
    'translation',
    'ticket-assistant',
    'weekly-insight',
  ]);
  expect(sets.body.data.at(-1)).toMatchObject({
    file: 'weekly-insight.json',
    skill: 'weekly-insight',
    cases: await casesIn('weekly-insight.json'),
    evalSetHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
    skillHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
    skillVersion: expect.any(String),
  });

  const triage = await send(reader, 'GET', '/supportEvalSets/ticket-triage');
  expect(triage.status).toBe(200);
  expect(triage.body.data.items).toHaveLength(
    await casesIn('ticket-triage.json'),
  );
  const [first] = triage.body.data.items;
  // The case's own input, without its id and expectation, which are shown apart.
  expect(first.input).toHaveProperty('title');
  expect(first.input).not.toHaveProperty('id');
  expect(first.input).not.toHaveProperty('expect');
  expect(first.expect).toHaveProperty('priority');
  // What every case is given: the tags triage chooses from.
  expect(triage.body.data.shared).toHaveProperty('tags');
  expect(triage.body.data.shared).not.toHaveProperty('cases');
  expect(
    (await send(reader, 'GET', '/supportEvalSets/unknown-set')).status,
  ).toBe(400);

  // Reading is not running: the reader is refused before anything is queued, and no model is called.
  const refused = await send(reader, 'POST', '/supportEvalJobs', {
    sets: ['weekly-insight'],
    model: 'fake/fake-chat',
  });
  expect(refused.status).toBe(403);
  expect(
    (await send(reader, 'POST', '/supportEvalJobs/weekly-insight/cancel'))
      .status,
  ).toBe(403);
  expect(await jobsOf(reader)).toEqual([]);
  expect(model.requests).toHaveLength(0);

  // Malformed input is refused too.
  for (const body of [
    { sets: [], model: 'fake/fake-chat' },
    { sets: ['weekly-insight', 'weekly-insight'], model: 'fake/fake-chat' },
    { sets: ['unknown'], model: 'fake/fake-chat' },
    { sets: ['weekly-insight'], model: 'no-slash' },
    // Only a model that is on.
    { sets: ['weekly-insight'], model: 'fake/not-offered' },
    { sets: ['weekly-insight'], model: 'fake/fake-chat', runs: 11 },
  ])
    expect((await send(lead, 'POST', '/supportEvalJobs', body)).status).toBe(
      400,
    );
  expect(
    (await send(lead, 'POST', '/supportEvalJobs/weekly-insight/cancel')).status,
  ).toBe(404);
});

test('an evaluation started from the page runs in the background, shows its progress and is recorded like the command’s', async ({
  app,
  testApp,
}) => {
  const { lead, reader, model: chosen } = await world(testApp);
  const connection = app.container.resolve(databaseManagerToken).connection();
  const release = holdNext();
  const started = await send(lead, 'POST', '/supportEvalJobs', {
    sets: ['translation', 'weekly-insight'],
    model: chosen,
    runs: 1,
  });
  expect(started.status).toBe(200);
  const translation = await casesIn('translation.json');
  const insight = await casesIn('weekly-insight.json');
  expect(started.body.data).toEqual([
    expect.objectContaining({
      evalSet: 'translation',
      model: chosen,
      runs: 1,
      done: 0,
      total: translation,
      startedBy: { id: lead.user.id, name: lead.user.name },
    }),
    expect.objectContaining({
      evalSet: 'weekly-insight',
      state: 'queued',
      total: insight,
    }),
  ]);
  // The first model call is held: the first set runs, the second waits for it.
  await vi.waitFor(() => expect(model.requests).toHaveLength(1));
  expect((await jobsOf(reader)).map((job) => [job.evalSet, job.state])).toEqual(
    [
      ['translation', 'running'],
      ['weekly-insight', 'queued'],
    ],
  );
  // The same set never runs twice at once; nothing more is queued.
  const again = await send(lead, 'POST', '/supportEvalJobs', {
    sets: ['ticket-triage', 'translation'],
    model: chosen,
  });
  expect(again.status).toBe(409);
  expect(again.body.error.reason).toBe('EVAL_SET_RUNNING');
  expect(await jobsOf(reader)).toHaveLength(2);

  release();
  await vi.waitFor(async () => expect(await jobsOf(reader)).toEqual([]), {
    timeout: 20_000,
  });
  // Every case of both sets, once.
  expect(model.requests).toHaveLength(translation + insight);
  const rows = await connection.query
    .selectFrom('supportEvalRuns')
    .selectAll()
    .where(
      'id',
      'in',
      started.body.data.map((job: Body) => job.id),
    )
    .orderBy('evalSet')
    .execute();
  // The model answered nothing usable: below the gate, as the command would record it.
  expect(rows).toEqual([
    expect.objectContaining({
      evalSet: 'translation',
      environment: 'page',
      startedById: lead.user.id,
      model: chosen,
      status: 'belowGate',
      runs: 1,
      cases: translation,
      minPass: 80,
    }),
    expect.objectContaining({
      evalSet: 'weekly-insight',
      environment: 'page',
      startedById: lead.user.id,
      status: 'belowGate',
      cases: insight,
    }),
  ]);
  const list = (await send(reader, 'GET', '/supportEvalRuns')).body
    .data as Body[];
  expect(
    list.find((set) => set.evalSet === 'weekly-insight')!.runs[0],
  ).toMatchObject({
    environment: 'page',
    startedBy: { id: lead.user.id, name: lead.user.name },
  });
  // The set's page shows it among its latest evaluations, case by case.
  const detail = (await send(reader, 'GET', '/supportEvalSets/weekly-insight'))
    .body.data;
  expect(detail.recentRuns[0].id).toBe(started.body.data[1].id);
  expect(detail.items[0].results[0]).toBe('failed');
});

test('a cancelled evaluation stops before its next model call and is not recorded; a queued one goes at once', async ({
  app,
  testApp,
}) => {
  const { lead, model: chosen } = await world(testApp);
  const connection = app.container.resolve(databaseManagerToken).connection();
  const release = holdNext();
  const started = await send(lead, 'POST', '/supportEvalJobs', {
    sets: ['ticket-grouping', 'auto-reply'],
    model: chosen,
    runs: 3,
  });
  expect(started.status).toBe(200);
  await vi.waitFor(() => expect(model.requests).toHaveLength(1));

  // The sets run in the order the page lists them: the second is the queued one.
  expect(
    (await send(lead, 'POST', '/supportEvalJobs/auto-reply/cancel')).body,
  ).toEqual({ data: { cancelled: true } });
  expect(
    (await send(lead, 'POST', '/supportEvalJobs/ticket-grouping/cancel'))
      .status,
  ).toBe(200);
  expect((await jobsOf(lead)).map((job) => [job.evalSet, job.state])).toEqual([
    ['ticket-grouping', 'cancelling'],
  ]);
  release();
  await vi.waitFor(async () => expect(await jobsOf(lead)).toEqual([]), {
    timeout: 20_000,
  });
  // The held call was the last one.
  expect(model.requests).toHaveLength(1);
  expect(
    await connection.query
      .selectFrom('supportEvalRuns')
      .select('id')
      .where(
        'id',
        'in',
        started.body.data.map((job: Body) => job.id),
      )
      .execute(),
  ).toEqual([]);
});

test('a partial translation evaluation runs and records only the selected case, even when interrupted', async ({
  app,
  testApp,
}) => {
  const { model: chosen } = await world(testApp);
  const [modelService, name] = chosen.split('/');
  const connection = app.container.resolve(databaseManagerToken).connection();
  const progress = vi.fn();
  const id = 'chinese-around-an-english-log';
  const options = {
    rootDir: EVAL_ROOT_DIR,
    agents: app.container.resolve(agentsToken),
    connection,
    model: { modelService: modelService!, model: name! },
    runs: 2,
    minPass: 80,
    environment: 'test',
    caseIds: [id],
    progress,
  };
  const { report } = await evaluateSet(translationSet, options);
  expect(progress.mock.calls).toEqual([
    [id, 1],
    [id, 2],
  ]);
  expect(model.requests).toHaveLength(2);
  expect(report).toMatchObject({ cases: 1, outcomes: [{ id }] });

  model.answer = { status: 401 };
  const runId = randomUUID();
  await expect(
    evaluateSet(translationSet, { ...options, id: runId }),
  ).rejects.toMatchObject({ code: 'EVAL_MODEL_UNAVAILABLE' });
  expect(model.requests).toHaveLength(3);
  const row = await connection.query
    .selectFrom('supportEvalRuns')
    .selectAll()
    .where('id', '=', runId)
    .executeTakeFirstOrThrow();
  expect(row).toMatchObject({ cases: 1, status: 'unverified', passAll: null });
  expect(JSON.parse(String(row.outcomes))).toMatchObject([{ id }]);
});

test('an unavailable model leaves the evaluation unverified, with its reason, as on the command line', async ({
  app,
  testApp,
}) => {
  const { lead, model: chosen } = await world(testApp);
  const connection = app.container.resolve(databaseManagerToken).connection();
  model.answer = { status: 401 };
  const started = await send(lead, 'POST', '/supportEvalJobs', {
    sets: ['ticket-brief'],
    model: chosen,
  });
  expect(started.status).toBe(200);
  await vi.waitFor(async () => expect(await jobsOf(lead)).toEqual([]), {
    timeout: 20_000,
  });
  // It stopped at the first call.
  expect(model.requests).toHaveLength(1);
  const row = await connection.query
    .selectFrom('supportEvalRuns')
    .selectAll()
    .where('id', '=', started.body.data[0].id)
    .executeTakeFirstOrThrow();
  expect(row).toMatchObject({
    evalSet: 'ticket-brief',
    environment: 'page',
    status: 'unverified',
    failureCode: 'EVAL_MODEL_UNAVAILABLE',
    passAll: null,
  });
});

test('an evaluation whose process stopped reads as interrupted, and may be cancelled or started again', async ({
  app,
  testApp,
}) => {
  const { lead, model: chosen } = await world(testApp);
  const connection = app.container.resolve(databaseManagerToken).connection();
  const long = new Date(Date.now() - 20 * 60_000);
  const left = (evalSet: string, id: string) => ({
    evalSet,
    id,
    batchId: `stopped-${id}`,
    position: 0,
    model: chosen,
    runs: 3,
    startedById: lead.user.id,
    createdAt: long,
    startedAt: long,
    done: 4,
    total: 21,
    cancelRequested: false,
    heartbeatAt: long,
  });
  await connection.query
    .insertInto('supportEvalJobs')
    .values([
      left('translation', 'stopped-1'),
      left('weekly-insight', 'stopped-2'),
    ])
    .execute();
  expect((await jobsOf(lead)).map((job) => [job.evalSet, job.state])).toEqual([
    ['translation', 'interrupted'],
    ['weekly-insight', 'interrupted'],
  ]);
  expect(
    (await send(lead, 'POST', '/supportEvalJobs/weekly-insight/cancel')).status,
  ).toBe(200);
  const started = await send(lead, 'POST', '/supportEvalJobs', {
    sets: ['translation'],
    model: chosen,
    runs: 1,
  });
  expect(started.status).toBe(200);
  expect(started.body.data[0].id).not.toBe('stopped-1');
  await vi.waitFor(async () => expect(await jobsOf(lead)).toEqual([]), {
    timeout: 20_000,
  });
});

/** Lets the next `count` calls answer at once, then holds the one after them until it is let go. */
function holdAfter(
  count: number,
  answer: { status: number } | { text: string } = { text: '' },
) {
  for (let index = 0; index < count; index += 1)
    model.script.push({ text: '' });
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  model.script.push({ ...answer, hold });
  return release;
}

const recorded = async (connection: DatabaseConnection, id: string) =>
  connection.query
    .selectFrom('supportEvalRuns')
    .select(['id', 'status', 'failureCode'])
    .where('id', '=', id)
    .execute();

test('a cancel accepted during the last model call keeps the result out; an evaluation that has ended can no longer be cancelled', async ({
  app,
  testApp,
}) => {
  const { lead, model: chosen } = await world(testApp);
  const connection = app.container.resolve(databaseManagerToken).connection();
  const calls = await casesIn('weekly-insight.json');
  const release = holdAfter(calls - 1);
  const started = await send(lead, 'POST', '/supportEvalJobs', {
    sets: ['weekly-insight'],
    model: chosen,
    runs: 1,
  });
  expect(started.status).toBe(200);
  await vi.waitFor(() => expect(model.requests).toHaveLength(calls), {
    timeout: 20_000,
  });
  // Every check before a call has passed: only the record is left to write.
  expect(
    (await send(lead, 'POST', '/supportEvalJobs/weekly-insight/cancel')).body,
  ).toEqual({ data: { cancelled: true } });
  release();
  await vi.waitFor(async () => expect(await jobsOf(lead)).toEqual([]), {
    timeout: 20_000,
  });
  expect(await recorded(connection, started.body.data[0].id)).toEqual([]);

  // The other way round: it ended and was recorded, so a cancel after it is refused rather than reported as done.
  const again = await send(lead, 'POST', '/supportEvalJobs', {
    sets: ['weekly-insight'],
    model: chosen,
    runs: 1,
  });
  await vi.waitFor(async () => expect(await jobsOf(lead)).toEqual([]), {
    timeout: 20_000,
  });
  expect(await recorded(connection, again.body.data[0].id)).toHaveLength(1);
  expect(
    (await send(lead, 'POST', '/supportEvalJobs/weekly-insight/cancel')).status,
  ).toBe(404);
});

test('a cancel accepted while the model turns out unavailable keeps the unverified record out too', async ({
  app,
  testApp,
}) => {
  const { lead, model: chosen } = await world(testApp);
  const connection = app.container.resolve(databaseManagerToken).connection();
  // The first call fails as unavailable, which ends a ticket evaluation as unverified.
  const release = holdAfter(0, { status: 401 });
  const started = await send(lead, 'POST', '/supportEvalJobs', {
    sets: ['ticket-brief'],
    model: chosen,
  });
  await vi.waitFor(() => expect(model.requests).toHaveLength(1));
  expect(
    (await send(lead, 'POST', '/supportEvalJobs/ticket-brief/cancel')).body,
  ).toEqual({ data: { cancelled: true } });
  release();
  await vi.waitFor(async () => expect(await jobsOf(lead)).toEqual([]), {
    timeout: 20_000,
  });
  expect(model.requests).toHaveLength(1);
  expect(await recorded(connection, started.body.data[0].id)).toEqual([]);
});

test('a set that took longer than the interrupted limit hands its batch on: the next set is not taken for interrupted', async ({
  app,
  testApp,
}) => {
  const { lead, model: chosen } = await world(testApp);
  const connection = app.container.resolve(databaseManagerToken).connection();
  const first = await casesIn('translation.json');
  const endFirst = holdAfter(first - 1);
  const startSecond = holdAfter(0);
  const started = await send(lead, 'POST', '/supportEvalJobs', {
    sets: ['translation', 'weekly-insight'],
    model: chosen,
    runs: 1,
  });
  expect(started.status).toBe(200);
  await vi.waitFor(() => expect(model.requests).toHaveLength(first), {
    timeout: 20_000,
  });
  // The first set has run, as far as anyone can tell, for 20 minutes: every row of the batch last moved then.
  await connection.query
    .updateTable('supportEvalJobs')
    .set({ heartbeatAt: new Date(Date.now() - 20 * 60_000) })
    .where('batchId', '=', started.body.data[0].batchId)
    .execute();
  endFirst();
  await vi.waitFor(() => expect(model.requests).toHaveLength(first + 1), {
    timeout: 20_000,
  });
  expect(await recorded(connection, started.body.data[0].id)).toHaveLength(1);
  // Starting another set clears interrupted batches: this one is not, and its second set goes on.
  expect(
    (
      await send(lead, 'POST', '/supportEvalJobs', {
        sets: ['ticket-grouping'],
        model: chosen,
        runs: 1,
      })
    ).status,
  ).toBe(200);
  expect(
    (await jobsOf(lead)).map((job) => [job.evalSet, job.state]),
  ).toContainEqual(['weekly-insight', 'running']);
  startSecond();
  await vi.waitFor(async () => expect(await jobsOf(lead)).toEqual([]), {
    timeout: 30_000,
  });
  expect(await recorded(connection, started.body.data[1].id)).toHaveLength(1);
});
