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
import { afterEach, expect, test } from 'vitest';

import EvalAssistant from '../../cli/commands/eval-assistant.js';
import EvalReplyDraft from '../../cli/commands/eval-reply-draft.js';
import EvalSummary from '../../cli/commands/eval-summary.js';
import EvalTriage from '../../cli/commands/eval-triage.js';
import EvalNextStep from '../../cli/commands/eval-next-step.js';
import EvalFollowUp from '../../cli/commands/eval-follow-up.js';
import {
  summaryFixtureRequest,
  type SummaryFixture,
} from '../../cli/commands/lib/summary-fixture.js';
import { configureAssistant } from '../../server/providers/support-agents/assistant.js';
import { agentRequestSystem } from '../../server/providers/support-agents/request-system.js';
import { draftRequest } from '../../server/providers/support-agents/draft.js';
import { triagePrompt } from '../../server/providers/support-agents/triage.js';
import { followUpRequest } from '../../server/providers/support-agents/follow-up.js';
import {
  nextStepPrompt,
  nextStepRequest,
} from '../../server/providers/support-agents/next-step.js';
import { readSkill } from '../../server/providers/support-agents/skills.js';
import EvalCustomerReply from '../../cli/commands/eval-customer-reply.js';
import EvalGrouping from '../../cli/commands/eval-grouping.js';
import EvalInsight from '../../cli/commands/eval-insight.js';
import EvalReplyReview from '../../cli/commands/eval-reply-review.js';
import createEvalRuns from '../../database/main/migrations/202611161200_create_support_eval_runs.js';
import createEvalJobs from '../../database/main/migrations/202611190200_create_support_eval_jobs.js';

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const definitions = [
  {
    name: 'summary',
    command: EvalSummary,
    file: 'ticket-summary.json',
    item: {
      title: 'E701',
      description:
        'CSV export with error E701 blocks the complete finance team. Every accountant needs the full monthly export to prepare the close, but retries on another supported browser fail too. The customer has supplied the reproduction steps and is waiting for support to investigate.',
      conversation: [],
      expect: { mustSay: [['E701']] },
    },
    good: JSON.stringify({ summary: 'CSV export fails with E701.' }),
    bad: JSON.stringify({ summary: 'An unrelated issue.' }),
  },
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
  const Bound = bindAppCommand(definition.command, {
    rootDir,
    id: `app:eval-${definition.name}`,
    loadRuntime: async () =>
      ({ env: {}, scope: { destroy: async () => {} } }) as never,
    createApp: () =>
      ({
        start: async () => {},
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
  return { Bound, requests, contents, database, recorded, rootDir };
}

test('case selection and explicit synthetic diagnostics run only three selected attempts', async () => {
  const { Bound, requests, recorded, rootDir } = await fixture(
    definitions[1],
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
    response: definitions[1].good,
    parse: { stage: 'judgment' },
  });
  expect(result.stdout + result.stderr).not.toContain(definitions[1].good);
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
  const { Bound, requests, recorded } = await fixture(definitions[1], -1);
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
    ...definitions[1],
    name: 'customer-reply',
    command: EvalCustomerReply,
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
        definition.name === 'summary'
          ? "The team's working language is English (`en`)."
          : "The customer's language is English (`en`).",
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
      definition.name === 'summary'
        ? 'ticket-summary'
        : definition.name === 'reply-draft'
          ? 'reply-draft'
          : 'ticket-assistant',
    );
    if (definition.name === 'summary') {
      const request = await summaryFixtureRequest(
        skill.text,
        definition.item as never,
      );
      expect(requests[0]?.system).toBe(
        agentRequestSystem(request.system, 'summary', 'en', 'en'),
      );
    }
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
    name: 'next-step',
    command: EvalNextStep,
    file: 'next-step.json',
    item: {
      state: {
        ticket: {
          title: 'E701',
          description: 'CSV export fails.',
          status: '新建',
          waitingOnCustomer: false,
          priority: 'normal',
          hasOwner: true,
          hoursUntilDue: 6,
          hoursSinceCustomerWrote: 1,
        },
        conversation: [],
        tasks: [],
        approvals: [],
        triageUndecided: false,
        replyDraftWaiting: false,
      },
      expect: { first: ['askInfo'] },
    },
    good: JSON.stringify({
      actions: [
        { kind: 'askInfo', reason: 'Need details.', text: 'Which version?' },
      ],
    }),
    bad: '',
  },
  {
    name: 'follow-up',
    command: EvalFollowUp,
    file: 'follow-up.json',
    item: {
      customerLanguage: 'en',
      conversation: ['CSV export fails.'],
      task: { title: 'Fix CSV export', notes: ['Released 3.4.8.'] },
      expect: { ready: true, mustSayAny: ['3.4.8'], language: 'en' },
    },
    good: JSON.stringify({ reply: 'Upgrade to 3.4.8.', ready: true }),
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
      definition.name === 'triage' ? 'ticket-triage' : definition.name;
    const skill = await readSkill(skillName);
    let request;
    if (definition.name === 'triage')
      request = triagePrompt(skill.text, [], definition.item as never);
    else if (definition.name === 'next-step')
      request = nextStepRequest(
        skill.text,
        nextStepPrompt(definition.item.state as never),
      );
    else
      request = followUpRequest(skill.text, {
        ticket: JSON.stringify({
          title: 'CSV export fails.',
          description: null,
          conversation: [
            { from: 'customerMessage', text: 'CSV export fails.' },
          ],
        }),
        task: JSON.stringify(definition.item.task),
      });
    expect(requests[0]?.system).toBe(
      agentRequestSystem(
        request.system,
        definition.name === 'next-step'
          ? 'nextStep'
          : definition.name === 'follow-up'
            ? 'followUp'
            : 'triage',
        'en',
        'en',
      ),
    );
    expect(requests[0]?.maxOutputTokens).toBe(4000);
  });
}

for (const definition of [...definitions, ...legacyDefinitions]) {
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

test('short summary fixtures stop before a model call', async () => {
  const definition = {
    ...definitions[0]!,
    item: { ...definitions[0]!.item, description: 'Too short.' },
  };
  const { Bound, requests } = await fixture(definition);
  const run = await runAppCommand(Bound, [
    '--model',
    'fixture/model',
    '--json',
  ]);
  expect(run.json()).toMatchObject({
    ok: false,
    error: { code: 'INVALID_EVAL_SET' },
  });
  expect(requests).toEqual([]);
});

test('summary fixtures read settled task notes and approval decisions through the product prompt builder', async () => {
  const set = JSON.parse(
    await readFile(
      new URL('../../ai/evals/ticket-summary.json', import.meta.url),
      'utf8',
    ),
  ) as { cases: (SummaryFixture & { id: string })[] };
  for (const item of set.cases) {
    const request = await summaryFixtureRequest('summary skill', item);
    const prompt = JSON.parse(request.prompt as string) as {
      conversation: { from: string; text: string }[];
    };
    if (item.id === 'completed-task-version')
      expect(prompt.conversation).toContainEqual({
        from: 'settled',
        text: expect.stringContaining('3.4.8'),
      });
    if (item.id === 'approval-rejected')
      expect(prompt.conversation).toContainEqual({
        from: 'settled',
        text: expect.stringContaining('duplicate charge was not found'),
      });
    if (item.id === 'reopened-task')
      expect(prompt.conversation).toContainEqual({
        from: 'settled',
        text: expect.stringContaining('was reopened'),
      });
  }
});

const caseDefinitions: EvalDefinition[] = [
  {
    name: 'customer-reply',
    command: EvalCustomerReply,
    file: 'customer-reply.json',
    setExtra: { sources: [] },
    item: { conversation: ['CSV export fails.'], expect: { kind: 'handoff' } },
    good: '',
    bad: '',
  },
  {
    name: 'grouping',
    command: EvalGrouping,
    file: 'ticket-grouping.json',
    item: { tickets: [], tasks: [], expect: { groups: [] } },
    good: '',
    bad: '',
  },
  {
    name: 'insight',
    command: EvalInsight,
    file: 'weekly-insight.json',
    item: { tickets: [], expect: { themes: [] } },
    good: '',
    bad: '',
  },
  {
    name: 'reply-review',
    command: EvalReplyReview,
    file: 'reply-review.json',
    item: {
      conversation: ['CSV export fails.'],
      reply: 'Upgrade to 3.4.8.',
      expect: { score: [4, 5] },
    },
    good: '',
    bad: '',
  },
];

for (const definition of caseDefinitions) {
  test(`${definition.name}: keeps its own judgment and writes a full record`, async () => {
    const { Bound, requests, contents, recorded } = await fixture(definition);
    const run = await runAppCommand(Bound, [
      '--runs',
      '2',
      '--model',
      'fixture/model',
      '--environment',
      'staging',
      '--json',
    ]);
    const output = run.json() as {
      ok: boolean;
      result?: Record<string, unknown>;
      error?: { code: string; details: Record<string, any> };
    };
    const report = output.ok ? output.result! : output.error!.details.report;
    if (!output.ok) {
      expect(output.error!.code).toBe('EVAL_BELOW_GATE');
      expect(output.error!.details.percent).toBe(
        Math.round(Number(report.passAll) * 100),
      );
    }
    expect(requests.length).toBeLessThanOrEqual(4);
    expect(report).toMatchObject({
      model: 'fixture/model',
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
      status: output.ok ? 'passed' : 'belowGate',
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
  });
}

for (const definition of [
  ...definitions,
  ...legacyDefinitions,
  ...caseDefinitions,
]) {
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
