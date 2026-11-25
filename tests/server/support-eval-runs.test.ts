import { randomUUID } from 'node:crypto';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { CommandError } from '@nocobase/app-cli';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { expect } from 'vitest';

import { recordEvaluation } from '../../server/providers/support-agents/eval-record.js';
import { createStandaloneServer } from '../../server/standalone.js';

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

async function get(session: Session, path: string) {
  const response = await session.fetch(path, {
    headers: { origin: 'http://localhost' },
  });
  return {
    status: response.status,
    body: (await response.json()) as Record<string, any>,
  };
}

let people = 0;
async function person(testApp: TestApp, admin: Session, sets: string[]) {
  const username = `evals${++people}`;
  const password = 'Support-test-123!';
  const created = await admin.fetch('/users', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    body: JSON.stringify({
      name: username,
      username,
      email: `${username}@example.test`,
      password,
      roleScopes: { app: sets },
    }),
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { username, password });
}

/** A finished evaluation of two cases, `x` and `y`, with the attempts given; written as an eval command writes it. */
function evaluate(
  connection: DatabaseConnection,
  evalSet: string,
  identity: { model?: string; skillHash?: string },
  attempts: Record<'x' | 'y', string[][]>,
) {
  const outcomes = Object.entries(attempts).map(([id, list]) => ({
    id,
    passed: list.filter((problems) => !problems.length).length,
    runs: list.length,
    problems: [...new Set(list.flat())],
    attempts: list.map((problems, index) => ({
      attempt: index + 1,
      problems,
    })),
  }));
  const runs = 3;
  return recordEvaluation(
    connection,
    {
      evalSet,
      environment: 'local',
      sourceCommit: null,
      model: identity.model ?? 'fake/model',
      runs,
      minPass: 80,
    },
    async () => ({
      runs,
      cases: 2,
      passAll:
        outcomes.filter((item) => item.passed === runs).length /
        outcomes.length,
      passOnce:
        outcomes.reduce((sum, item) => sum + item.passed, 0) / (runs * 2),
      skillVersion: 'v1',
      skillHash: identity.skillHash ?? 'a'.repeat(64),
      evalSetHash: 'b'.repeat(64),
      outcomes,
    }),
  );
}

const pass = [[], [], []];
const fail = [[], ['priority urgent'], []];

test('evaluations are read with the Agent settings read permission, by set and against the one before', async ({
  app,
  testApp,
  request,
}) => {
  const connection = app.container.resolve(databaseManagerToken).connection();
  await connection.query.deleteFrom('supportEvalRuns').allowAllRows().execute();
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, ['support-supervisor']);
  const agent = await person(testApp, admin, ['support-agent']);

  // Nobody evaluated yet: an empty list, for the page to say how evaluations are run.
  expect((await request('/supportEvalRuns')).status).toBe(401);
  expect((await get(agent, '/supportEvalRuns')).status).toBe(403);
  expect(await get(lead, '/supportEvalRuns')).toEqual({
    status: 200,
    body: { data: [] },
  });

  await evaluate(connection, 'ticket-triage', {}, { x: pass, y: fail });
  const second = await evaluate(
    connection,
    'ticket-triage',
    {},
    { x: fail, y: pass },
  );
  expect(second.passedGate).toBe(false);
  await evaluate(
    connection,
    'ticket-triage',
    { model: 'other/model' },
    { x: fail, y: pass },
  );
  await expect(
    recordEvaluation(
      connection,
      {
        evalSet: 'customer-reply',
        environment: 'startup:baseline',
        sourceCommit: 'c'.repeat(40),
        model: 'fake/model',
        runs: 3,
        minPass: 80,
      },
      async (progress) => {
        progress.caseIds = ['x', 'y'];
        progress.outcomes.push({
          id: 'x',
          passed: 1,
          runs: 3,
          problems: [],
          attempts: [{ attempt: 1, problems: [] }],
        });
        throw new CommandError('Evaluation stopped.', {
          code: 'EVAL_MODEL_UNAVAILABLE',
        });
      },
    ),
  ).rejects.toMatchObject({ code: 'EVAL_MODEL_UNAVAILABLE' });

  const list = await get(lead, '/supportEvalRuns');
  expect(list.status).toBe(200);
  expect(
    list.body.data.map((set: { evalSet: string; runs: unknown[] }) => [
      set.evalSet,
      set.runs.length,
    ]),
  ).toEqual([
    ['customer-reply', 1],
    ['ticket-triage', 3],
  ]);
  const [unverified] = list.body.data[0].runs;
  expect(unverified).toMatchObject({
    status: 'unverified',
    failureCode: 'EVAL_MODEL_UNAVAILABLE',
    environment: 'startup:baseline',
    passAll: null,
    passedGate: false,
  });
  expect(unverified).not.toHaveProperty('outcomes');
  const [latest, middle, first] = list.body.data[1].runs;
  expect(latest.model).toBe('other/model');

  // The first has nothing before it.
  expect(
    (await get(lead, `/supportEvalRuns/${first.id}`)).body.data.comparison,
  ).toBeNull();
  const compared = (await get(lead, `/supportEvalRuns/${middle.id}`)).body.data;
  expect(compared.outcomes[0]).toEqual({
    id: 'x',
    passed: 2,
    runs: 3,
    problems: ['priority urgent'],
    attempts: [
      { attempt: 1, problems: [] },
      { attempt: 2, problems: ['priority urgent'] },
      { attempt: 3, problems: [] },
    ],
  });
  expect(compared.comparison).toMatchObject({
    previous: { id: first.id },
    comparable: true,
    differences: [],
    passAllChange: 0,
    passOnceChange: 0,
    newlyFailing: ['x'],
    fixed: ['y'],
  });
  // Another model: shown, but marked as not directly comparable.
  expect(
    (await get(lead, `/supportEvalRuns/${latest.id}`)).body.data.comparison,
  ).toMatchObject({
    previous: { id: middle.id },
    comparable: false,
    differences: ['model'],
    newlyFailing: [],
    fixed: [],
  });
  // Unverified keeps what ran and marks the rest.
  const stopped = (await get(lead, `/supportEvalRuns/${unverified.id}`)).body
    .data;
  expect(stopped.outcomes.map((item: any) => item.attempts)).toEqual([
    [
      { attempt: 1, problems: [] },
      { attempt: 2, problems: [], notRun: true },
      { attempt: 3, problems: [], notRun: true },
    ],
    [1, 2, 3].map((attempt) => ({ attempt, problems: [], notRun: true })),
  ]);

  expect((await request(`/supportEvalRuns/${latest.id}`)).status).toBe(401);
  expect((await get(agent, `/supportEvalRuns/${latest.id}`)).status).toBe(403);
  const missing = await get(lead, '/supportEvalRuns/missing');
  expect(missing.status).toBe(404);
  expect(missing.body.error.reason).toBe('EVAL_RUN_NOT_FOUND');
});

test("the list answers each set's latest five and how many it has; the rest are read a page at a time", async ({
  app,
  testApp,
  request,
}) => {
  const connection = app.container.resolve(databaseManagerToken).connection();
  await connection.query.deleteFrom('supportEvalRuns').allowAllRows().execute();
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, ['support-supervisor']);
  const agent = await person(testApp, admin, ['support-agent']);

  // Seven evaluations of one set, told apart by their model, and one of another.
  for (let index = 1; index <= 7; index += 1)
    await evaluate(
      connection,
      'ticket-triage',
      { model: `fake/model-${index}` },
      { x: pass, y: pass },
    );
  await evaluate(connection, 'customer-reply', {}, { x: pass, y: pass });

  const list = (await get(lead, '/supportEvalRuns')).body.data as {
    evalSet: string;
    total: number;
    runs: { model: string }[];
  }[];
  expect(list.map((set) => [set.evalSet, set.runs.length, set.total])).toEqual([
    ['customer-reply', 1, 1],
    ['ticket-triage', 5, 7],
  ]);
  expect(list[1]!.runs.map((run) => run.model)).toEqual(
    [7, 6, 5, 4, 3].map((index) => `fake/model-${index}`),
  );

  // The history: newest first, paged, without the cases.
  const path = '/supportEvalSets/ticket-triage/runs';
  expect((await request(path)).status).toBe(401);
  expect((await get(agent, path)).status).toBe(403);
  const first = await get(lead, `${path}?pageSize=3`);
  expect(first.status).toBe(200);
  expect(first.body.meta).toEqual({ page: 1, pageSize: 3, total: 7 });
  expect(first.body.data.map((run: { model: string }) => run.model)).toEqual(
    [7, 6, 5].map((index) => `fake/model-${index}`),
  );
  expect(first.body.data[0]).not.toHaveProperty('outcomes');
  const last = await get(lead, `${path}?page=3&pageSize=3`);
  expect(last.body.data.map((run: { model: string }) => run.model)).toEqual([
    'fake/model-1',
  ]);
  expect(last.body.meta).toEqual({ page: 3, pageSize: 3, total: 7 });
  // A name nothing was evaluated under, as a retired set's would be read, is an empty list; a page size over the cap
  // and a name that is no set's are refused.
  expect((await get(lead, '/supportEvalSets/long-gone/runs')).body).toEqual({
    data: [],
    meta: { page: 1, pageSize: 20, total: 0 },
  });
  expect((await get(lead, `${path}?pageSize=101`)).status).toBe(400);
  expect((await get(lead, '/supportEvalSets/Not_A_Set/runs')).status).toBe(400);
});
