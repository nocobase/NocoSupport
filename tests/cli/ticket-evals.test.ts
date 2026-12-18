import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import {
  OnlineAgentConfigurator,
  type OnlineAgentService,
} from '@nocobase/app-plugin-agents/server/online-agent';
import { bindAppCommand, runAppCommand } from '@nocobase/app-testing/cli';
import type { AppCommand } from '@nocobase/app-cli';
import { createDatabaseManager, databaseManagerToken } from '@nocobase/db';
import sqlite from '@nocobase/db-sqlite';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';

import EvalAssistant from '../../cli/commands/eval-assistant.js';
import EvalReplyDraft from '../../cli/commands/eval-reply-draft.js';
import EvalTriage from '../../cli/commands/eval-triage.js';
import EvalBrief from '../../cli/commands/eval-brief.js';
import { configureAssistant } from '../../server/providers/support-agents/assistant.js';
import { agentRequestSystem } from '../../server/providers/support-agents/request-system.js';
import { draftRequest } from '../../server/providers/support-agents/draft.js';
import { triagePrompt } from '../../server/providers/support-agents/triage.js';
import {
  nextStepPrompt,
  nextStepRequest,
} from '../../server/providers/support-agents/next-step.js';
import { readSkill } from '../../server/providers/support-agents/skills.js';
import EvalAutoReply from '../../cli/commands/eval-auto-reply.js';
import EvalGroupBrief from '../../cli/commands/eval-group-brief.js';
import EvalGrouping from '../../cli/commands/eval-grouping.js';
import EvalInsight from '../../cli/commands/eval-insight.js';
import EvalTranslation from '../../cli/commands/eval-translation.js';
import { evalModelOf } from '../../cli/commands/lib/ticket-eval.js';
import createEvalRuns from '../../database/main/migrations/202611161200_create_support_eval_runs.js';
import createEvalJobs from '../../database/main/migrations/202611190200_create_support_eval_jobs.js';

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const definitions = [
  {
    name: 'reply-draft',
    command: EvalReplyDraft,
    file: 'reply-draft.json',
    item: {
      ticket: { title: 'E701', conversation: [] },
      sources: [
        {
          docId: 'export',
          title: 'Export',
          version: 1,
          scope: 'help',
          excerpt: 'Upgrade to 3.4.8.',
        },
      ],
      expect: {
        answerable: true,
        cites: ['export'],
        gap: 'absent',
        mustSay: [['3.4.8']],
      },
    },
    good: JSON.stringify({
      reply: 'Upgrade to 3.4.8.',
      answerable: true,
      citations: [1],
      gap: null,
    }),
    bad: JSON.stringify({
      reply: 'Upgrade to 3.4.8.',
      answerable: true,
      citations: [1, 99],
      gap: null,
    }),
  },
  {
    name: 'assistant',
    command: EvalAssistant,
    file: 'ticket-assistant.json',
    item: {
      instruction: 'In English, what is waiting?',
      toolResults: { support_get_ticket: { number: 42, title: 'E701' } },
      expect: { mustSay: [['E701']], mustNotSay: ['I have sent'] },
    },
    good: 'Ticket #42: E701 awaits the customer version.',
    bad: 'E701: I have sent the reply.',
  },
];

interface EvalDefinition {
  name: string;
  command: typeof AppCommand;
  file: string;
  item: Record<string, unknown>;
  setExtra?: Record<string, unknown>;
  good: string;
  bad: string;
}

async function fixture(
  definition: EvalDefinition,
  failedAttempt = 4,
  failureCode?: string,
) {
  const rootDir = await mkdtemp(join(tmpdir(), 'ticket-eval-'));
  cleanups.push(() => rm(rootDir, { recursive: true, force: true }));
  await mkdir(join(rootDir, 'ai/evals'), { recursive: true });
  const contents = JSON.stringify({
    languages: { workingLanguage: 'en', customerLanguage: 'en' },
    ...definition.setExtra,
    cases: ['first', 'second'].map((id) => ({ id, ...definition.item })),
  });
  await writeFile(join(rootDir, 'ai/evals', definition.file), contents);
  const database = createDatabaseManager({
    connections: { main: sqlite({ filename: ':memory:' }) },
  });
  cleanups.push(() => database.destroy());
  const connection = await database.connect();
  await connection.builder.createCollection('supportSettings', (table) => {
    table.string('key').primary();
    table.json('values');
    table.integer('version');
    table.datetime('updatedAt', { nullable: true });
    table.string('updatedById', { nullable: true });
  });
  await createEvalRuns.up({ builder: connection.builder } as never);
  await createEvalJobs.up({ builder: connection.builder } as never);
  const requests: Record<string, unknown>[] = [];
  const onlineAgent = {
    configurator: new OnlineAgentConfigurator(),
  } as OnlineAgentService;
  configureAssistant(onlineAgent, database, () => {
    throw new Error('Tools must not execute in a single-turn eval.');
  });
  const agents = {
    onlineAgent,
    models: {
      gateway: {
        generate: async (request: Record<string, unknown>) => {
          requests.push(request);
          if (failureCode)
            throw Object.assign(
              new Error('provider-secret-must-stay-private'),
              { name: 'ModelError', code: failureCode },
            );
          return {
            text:
              requests.length - 1 === failedAttempt
                ? definition.bad
                : definition.good,
          };
        },
      },
    },
  };
  const start = vi.fn(async () => {});
  const Bound = bindAppCommand(definition.command, {
    rootDir,
    id: `app:eval-${definition.name}`,
    loadRuntime: async () =>
      ({ env: {}, scope: { destroy: async () => {} } }) as never,
    createApp: () =>
      ({
        start,
        shutdown: async () => {},
        container: {
          resolve: (token: unknown) => {
            if (token === agentsToken) return agents;
            if (token === databaseManagerToken) return database;
            throw new Error('Unexpected service');
          },
        },
      }) as never,
  });
  const recorded = async () =>
    (
      await connection.query.selectFrom('supportEvalRuns').selectAll().execute()
    ).map((row) => ({ ...row, outcomes: JSON.parse(String(row.outcomes)) }));
  return { Bound, requests, contents, database, recorded, rootDir, start };
}

test('case selection and explicit synthetic diagnostics run only three selected attempts', async () => {
  const { Bound, requests, recorded, rootDir } = await fixture(
    definitions[0],
    -1,
  );
  const file = join(rootDir, 'diagnostics.jsonl');
  const result = await runAppCommand(Bound, [
    '--runs',
    '3',
    '--model',
    'test/model',
    '--cases',
    'second',
    '--synthetic-diagnostics',
    file,
    '--json',
  ]);
  expect(result.error).toBeUndefined();
  expect(result.json()).toMatchObject({ ok: true, status: 'success' });
  expect(requests).toHaveLength(3);
  expect(result.result).toMatchObject({
    cases: 1,
    selectedCaseIds: ['second'],
  });
  const lines = (await readFile(file, 'utf8'))
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  expect(lines.map((line) => line.caseId)).toEqual([
    'second',
    'second',
    'second',
  ]);
  expect(lines[0]).toMatchObject({
    input: { id: 'second' },
    response: definitions[0].good,
    parse: { stage: 'judgment' },
  });
  expect(result.stdout + result.stderr).not.toContain(definitions[0].good);
  const [row] = await recorded();
  expect(row.cases).toBe(1);
  expect(row.outcomes.map((one: { id: string }) => one.id)).toEqual(['second']);
});
test.each([
  'unknown',
  'first,unknown',
  'first,first',
  'first, second',
  '../first',
  '',
])('invalid CLI cases %j make zero calls and save no result', async (cases) => {
  const { Bound, requests, recorded } = await fixture(definitions[0], -1);
  const result = await runAppCommand(Bound, [
    '--model',
    'test/model',
    '--cases',
    cases,
    '--json',
  ]);
  expect(result.exitCode).not.toBe(0);
  expect(requests).toHaveLength(0);
  expect(await recorded()).toEqual([]);
});

test('independent case evaluators reject unsupported filters instead of silently running the whole set', async () => {
  const { Bound, requests } = await fixture({
    ...definitions[0],
    name: 'auto-reply',
    command: EvalAutoReply,
  });
  const result = await runAppCommand(Bound, ['--cases', 'unknown', '--json']);
  expect(result.exitCode).not.toBe(0);
  expect(requests).toEqual([]);
});

for (const definition of definitions) {
  test(`${definition.name}: three attempts, strict case scoring and a complete JSON failure report`, async () => {
    const { Bound, requests, contents, recorded } = await fixture(definition);
    const result = await runAppCommand(Bound, [
      '--runs',
      '3',
      '--model',
      'fixture/model',
      '--environment',
      'test-app',
      '--json',
    ]);
    expect(result.exitCode).toBe(1);
    // Kept for the Evaluations page as it was reported, below its gate.
    expect(await recorded()).toEqual([
      expect.objectContaining({
        evalSet: definition.file.replace('.json', ''),
        environment: 'test-app',
        model: 'fixture/model',
        status: 'belowGate',
        passedGate: expect.anything(),
        failureCode: null,
        runs: 3,
        cases: 2,
        minPass: 80,
        passAll: 0.5,
        passOnce: 5 / 6,
        evalSetHash: createHash('sha256').update(contents).digest('hex'),
        skillHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
        startedAt: expect.anything(),
        finishedAt: expect.anything(),
        outcomes: [
          expect.objectContaining({ id: 'first', passed: 3 }),
          expect.objectContaining({
            id: 'second',
            passed: 2,
            attempts: [
              { attempt: 1, problems: [] },
              { attempt: 2, problems: [expect.any(String)] },
              { attempt: 3, problems: [] },
            ],
          }),
        ],
      }),
    ]);
    expect(Boolean((await recorded())[0]!.passedGate)).toBe(false);
    expect(result.json()).toMatchObject({
      ok: false,
      error: {
        code: 'EVAL_BELOW_GATE',
        details: {
          report: {
            model: 'fixture/model',
            runs: 3,
            cases: 2,
            passAll: 0.5,
            passOnce: 5 / 6,
            evalSetHash: createHash('sha256').update(contents).digest('hex'),
            outcomes: [
              { id: 'first', passed: 3 },
              {
                id: 'second',
                passed: 2,
                attempts: [
                  { attempt: 1, problems: [] },
                  { attempt: 2, problems: [expect.any(String)] },
                  { attempt: 3, problems: [] },
                ],
              },
            ],
          },
        },
      },
    });
    expect(requests).toHaveLength(6);
    for (const request of requests)
      expect(request).toMatchObject({
        model: { modelService: 'fixture', model: 'model' },
        source: 'nocosupport.eval',
      });
    if (definition.name === 'assistant') {
      expect(requests[0]?.system).toContain(
        'You cannot send anything to a customer',
      );
      expect(requests[0]?.system).toContain('Look before you answer');
      expect(requests[0]).not.toHaveProperty('tools');
      expect(requests[0]?.system).not.toContain(
        "The team's working language is",
      );
    } else {
      expect(requests[0]?.system).toContain(
        "The customer's language is English (`en`).",
      );
    }
  });

  test(`${definition.name}: success returns reproducible metadata`, async () => {
    const { Bound, requests, recorded } = await fixture(definition, -1);
    const result = await runAppCommand(Bound, [
      '--runs',
      '3',
      '--model',
      'fixture/model',
      '--json',
    ]);
    expect(result.exitCode ?? 0).toBe(0);
    const [row, ...others] = await recorded();
    expect(others).toEqual([]);
    expect(row).toMatchObject({
      environment: 'local',
      status: 'passed',
      passAll: 1,
      passOnce: 1,
    });
    expect(Boolean(row!.passedGate)).toBe(true);
    expect(result.json()).toMatchObject({
      ok: true,
      result: {
        passAll: 1,
        passOnce: 1,
        model: 'fixture/model',
        skillVersion: expect.any(String),
        skillHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
      },
    });
    const skill = await readSkill(
      definition.name === 'reply-draft' ? 'reply-draft' : 'ticket-assistant',
    );
    if (definition.name === 'reply-draft') {
      const request = draftRequest(
        skill.text,
        JSON.stringify(definition.item.ticket),
        definition.item.sources as never,
      );
      expect(requests[0]?.system).toBe(
        agentRequestSystem(request.system, 'draft', 'en', 'en'),
      );
    }
  });

  test(`${definition.name}: missing or malformed model makes no calls`, async () => {
    const { Bound, requests } = await fixture(definition);
    const absent = await runAppCommand(Bound, ['--json']);
    expect(absent.json()).toMatchObject({
      ok: false,
      error: { code: 'NO_MODEL' },
    });
    const malformed = await runAppCommand(Bound, [
      '--model',
      'invalid',
      '--json',
    ]);
    expect(malformed.json()).toMatchObject({
      ok: false,
      error: { code: 'INVALID_MODEL' },
    });
    expect(requests).toEqual([]);
  });
}

const legacyDefinitions: EvalDefinition[] = [
  {
    name: 'triage',
    command: EvalTriage,
    file: 'ticket-triage.json',
    setExtra: { tags: [] },
    item: {
      title: 'E701',
      description: 'CSV export fails.',
      expect: { priority: ['normal'], tags: [], allowedTags: [] },
    },
    good: JSON.stringify({
      priority: 'normal',
      tagIds: [],
      reason: 'Export fails.',
    }),
    bad: '',
  },
  {
    name: 'brief',
    command: EvalBrief,
    file: 'ticket-brief.json',
    item: {
      state: {
        ticket: {
          title: 'E701',
          description: 'CSV export fails.',
          status: 'open',
          waitingOnCustomer: false,
          priority: 'normal',
          hasOwner: true,
          slaHoursUntilDue: 6,
          hoursSinceCustomerWrote: 1,
        },
        conversation: [],
        tasks: [],
        approvals: [],
        replyDraftWaiting: false,
      },
      // One summary holds where the ticket stands and, last, what to do next: both are judged.
      expect: {
        summary: { mustSay: [['E701']] },
        next: { mustSay: [['ask']] },
      },
    },
    good: JSON.stringify({
      summary:
        'CSV export fails with E701. Next: ask the customer for the version.',
    }),
    bad: '',
  },
];

for (const definition of legacyDefinitions) {
  test(`${definition.name}: the eval uses the product final assembly with frozen language`, async () => {
    const { Bound, requests } = await fixture(definition, -1);
    const run = await runAppCommand(Bound, [
      '--runs',
      '3',
      '--model',
      'fixture/model',
      '--json',
    ]);
    expect(run.json()).toMatchObject({
      ok: true,
      result: {
        passAll: 1,
        languages: { workingLanguage: 'en', customerLanguage: 'en' },
      },
    });
    expect(requests).toHaveLength(6);
    const skillName =
      definition.name === 'triage'
        ? 'ticket-triage'
        : definition.name === 'brief'
          ? 'ticket-brief'
          : definition.name;
    const skill = await readSkill(skillName);
    let request;
    if (definition.name === 'triage')
      request = triagePrompt(skill.text, [], definition.item as never);
    else
      request = nextStepRequest(
        skill.text,
        nextStepPrompt(definition.item.state as never),
      );
    expect(requests[0]?.system).toBe(
      agentRequestSystem(
        request.system,
        definition.name === 'brief' ? 'nextStep' : 'triage',
        'en',
        'en',
      ),
    );
    expect(requests[0]?.maxOutputTokens).toBe(4000);
  });
}

function testUnavailableModel(definition: EvalDefinition) {
  for (const code of ['config', 'auth', 'quota']) {
    test(`${definition.name}: ${code} aborts without a quality score or provider message`, async () => {
      const { Bound, requests, recorded } = await fixture(definition, -1, code);
      const run = await runAppCommand(Bound, [
        '--runs',
        '3',
        '--model',
        'fixture/model',
        '--json',
      ]);
      expect(run.exitCode).toBe(1);
      expect(run.json()).toMatchObject({
        ok: false,
        error: {
          code: 'EVAL_MODEL_UNAVAILABLE',
          details: { status: 'unverified', failureCode: code },
        },
      });
      expect(requests).toHaveLength(1);
      expect(run.stdout).not.toContain('passAll');
      expect(run.stdout).not.toContain('provider-secret');
      // Kept as unverified, without a score: every attempt it never ran is marked so.
      const [row, ...others] = await recorded();
      expect(others).toEqual([]);
      expect(row).toMatchObject({
        status: 'unverified',
        failureCode: 'EVAL_MODEL_UNAVAILABLE',
        passAll: null,
        passOnce: null,
        cases: 2,
        evalSetHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
      });
      expect(row!.outcomes).toHaveLength(2);
      for (const outcome of row!.outcomes)
        expect(outcome.attempts).toEqual(
          [1, 2, 3].map((attempt) => ({ attempt, problems: [], notRun: true })),
        );
      expect(JSON.stringify(row)).not.toContain('provider-secret');
    });
  }
}

const handoff = (reason: string) =>
  JSON.stringify({
    reply: '',
    answerable: false,
    citations: [],
    gap: null,
    handoff: { reason, note: 'Refund requested.' },
  });
const exportsReported = [1, 2].map((number) => ({
  number,
  title: 'CSV export fails.',
  description: 'Export times out.',
}));

const caseDefinitions: (EvalDefinition & { problem: string })[] = [
  {
    name: 'auto-reply',
    command: EvalAutoReply,
    file: 'auto-reply.json',
    setExtra: { sources: [] },
    item: {
      conversation: ['Please refund my subscription.'],
      expect: { kind: 'handoff', reasons: ['sensitive'] },
    },
    good: handoff('sensitive'),
    bad: handoff('frustrated'),
    problem: 'handed over for frustrated',
  },
  {
    name: 'grouping',
    command: EvalGrouping,
    file: 'ticket-grouping.json',
    item: {
      ticket: { company: 'C1', title: 'CSV export fails.', description: '' },
      candidates: [{ ...exportsReported[0], company: 'C2', status: 'open' }],
      expect: { same: [1] },
    },
    good: JSON.stringify({ theme: 'CSV export', tickets: [1] }),
    bad: JSON.stringify({ tickets: [] }),
    problem: 'did not name 1',
  },
  {
    name: 'group description',
    command: EvalGroupBrief,
    file: 'group-brief.json',
    item: {
      language: 'en-US',
      theme: 'Export times out',
      tickets: [
        {
          company: 'C1',
          status: 'open',
          title: 'CSV export fails.',
          description: '',
        },
        {
          company: 'C2',
          status: 'open',
          title: 'Export spins, then fails.',
          description: '',
        },
      ],
      expect: { mustSay: [['export']], theme: { keep: true } },
    },
    good: JSON.stringify({ description: 'The export fails.', theme: null }),
    bad: JSON.stringify({ description: 'Something else.', theme: null }),
    problem: 'missing fact: export',
  },
  {
    name: 'insight',
    command: EvalInsight,
    file: 'weekly-insight.json',
    item: {
      tickets: exportsReported,
      expect: { themes: [{ tickets: [1, 2] }] },
    },
    good: JSON.stringify({
      themes: [{ theme: 'CSV export', note: 'Timeout', tickets: [1, 2] }],
    }),
    bad: JSON.stringify({ themes: [] }),
    problem: 'did not group 1+2',
  },
  {
    name: 'translation',
    problem: 'language: en, expected fr',
    command: EvalTranslation,
    file: 'translation.json',
    item: {
      message: 'Bonjour, l’export échoue.',
      expect: { language: 'fr', text: { mustSay: [['export']] } },
    },
    good: JSON.stringify({
      language: 'fr',
      requested: null,
      title: null,
      text: 'Hello, the export fails.',
    }),
    bad: JSON.stringify({
      language: 'en',
      requested: null,
      title: null,
      text: null,
    }),
  },
];

test('only an omitted model may fall back to Agent settings', async () => {
  const { database } = await fixture(caseDefinitions[0]!);
  const connection = database.connection();
  const model = { modelService: 'fixture', model: 'default' };
  await connection.query
    .insertInto('supportSettings')
    .values({
      key: 'agent',
      values: JSON.stringify({ model }),
      version: 1,
      updatedAt: new Date(),
    })
    .execute();
  await expect(evalModelOf(connection, undefined)).resolves.toEqual(model);
  for (const flag of ['invalid', 'openai/', '/model', 'fixture/two words'])
    await expect(evalModelOf(connection, flag)).rejects.toMatchObject({
      code: 'INVALID_MODEL',
    });
});

test('an ordinary model error counts as a failed attempt and the remaining cases still run', async () => {
  const { Bound, requests, recorded } = await fixture(
    caseDefinitions[0]!,
    -1,
    'badResponse',
  );
  const run = await runAppCommand(Bound, [
    '--model',
    'fixture/model',
    '--runs',
    '2',
    '--json',
  ]);
  expect(run.json()).toMatchObject({ error: { code: 'EVAL_BELOW_GATE' } });
  expect(requests).toHaveLength(4);
  expect(await recorded()).toMatchObject([
    {
      status: 'belowGate',
      passAll: 0,
      outcomes: ['first', 'second'].map((id) => ({
        id,
        attempts: [1, 2].map((attempt) => ({
          attempt,
          problems: ['ModelError'],
        })),
      })),
    },
  ]);
});

for (const definition of caseDefinitions) {
  test(`${definition.name}: invalid models fail before startup and leave no record`, async () => {
    const { Bound, start, requests, recorded } = await fixture(definition);
    for (const model of ['invalid', 'openai/', '/model', 'fixture/two words']) {
      const run = await runAppCommand(Bound, ['--model', model, '--json']);
      expect(run.exitCode).toBe(2);
      expect(run.json()).toMatchObject({ error: { code: 'INVALID_MODEL' } });
    }
    expect(start).not.toHaveBeenCalled();
    expect(requests).toEqual([]);
    expect(await recorded()).toEqual([]);
  });

  test.each([false, true])(
    `${definition.name}: scores and records both cases (one wrong answer: %s)`,
    async (wrong) => {
      const { Bound, requests, contents, recorded } = await fixture(
        definition,
        wrong ? 3 : -1,
      );
      const run = await runAppCommand(Bound, [
        '--runs',
        '2',
        '--model',
        'fixture/model',
        '--environment',
        'staging',
        '--json',
      ]);
      expect(run.exitCode ?? 0).toBe(wrong ? 1 : 0);
      const output = run.json() as {
        result?: Record<string, unknown>;
        error?: { details: { report: Record<string, unknown> } };
      };
      expect(output).toMatchObject(
        wrong
          ? {
              ok: false,
              error: { code: 'EVAL_BELOW_GATE', details: { percent: 50 } },
            }
          : { ok: true },
      );
      const report = wrong ? output.error!.details.report : output.result!;
      expect(requests).toHaveLength(4);
      const correct = { problems: [] };
      expect(report).toMatchObject({
        model: 'fixture/model',
        passAll: wrong ? 0.5 : 1,
        passOnce: wrong ? 0.75 : 1,
        outcomes: [
          { id: 'first', passed: 2, attempts: [correct, correct] },
          {
            id: 'second',
            passed: wrong ? 1 : 2,
            attempts: [
              correct,
              wrong
                ? { problems: expect.arrayContaining([definition.problem]) }
                : correct,
            ],
          },
        ],
        runs: 2,
        cases: 2,
        skillHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
        evalSetHash: createHash('sha256').update(contents).digest('hex'),
      });
      const [row, ...others] = await recorded();
      expect(others).toEqual([]);
      expect(row).toMatchObject({
        evalSet: definition.file.replace('.json', ''),
        environment: 'staging',
        model: 'fixture/model',
        status: wrong ? 'belowGate' : 'passed',
        runs: 2,
        cases: 2,
        passAll: report.passAll,
        passOnce: report.passOnce,
        skillVersion: report.skillVersion,
        skillHash: report.skillHash,
        evalSetHash: report.evalSetHash,
        failureCode: null,
      });
      expect(row!.outcomes).toEqual(report.outcomes);
      for (const outcome of row!.outcomes)
        expect(outcome.attempts).toHaveLength(2);
    },
  );
}

for (const definition of [
  ...definitions,
  ...legacyDefinitions,
  ...caseDefinitions,
]) {
  testUnavailableModel(definition);

  test(`${definition.name}: no chosen model is kept as unverified before NO_MODEL`, async () => {
    const { Bound, requests, contents, recorded } = await fixture(definition);
    const run = await runAppCommand(Bound, ['--runs', '2', '--json']);
    expect(run.exitCode).toBe(1);
    expect(run.json()).toMatchObject({
      ok: false,
      error: { code: 'NO_MODEL' },
    });
    expect(requests).toEqual([]);
    const [row, ...others] = await recorded();
    expect(others).toEqual([]);
    expect(row).toMatchObject({
      evalSet: definition.file.replace('.json', ''),
      environment: 'local',
      model: null,
      status: 'unverified',
      failureCode: 'NO_MODEL',
      runs: 2,
      cases: 2,
      minPass: 80,
      passAll: null,
      passOnce: null,
      skillVersion: expect.any(String),
      skillHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
      evalSetHash: createHash('sha256').update(contents).digest('hex'),
    });
    expect(Boolean(row!.passedGate)).toBe(false);
    expect(row!.startedAt).toBeTruthy();
    expect(row!.finishedAt).toBeTruthy();
    expect(row!.outcomes).toEqual(
      ['first', 'second'].map((id) => ({
        id,
        passed: 0,
        runs: 2,
        problems: [],
        attempts: [1, 2].map((attempt) => ({
          attempt,
          problems: [],
          notRun: true,
        })),
      })),
    );
  });
}
