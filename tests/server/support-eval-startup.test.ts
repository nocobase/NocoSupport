import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import { createDatabaseManager } from '@nocobase/db';
import sqlite from '@nocobase/db-sqlite';
import {
  OnlineAgentConfigurator,
  type OnlineAgentService,
} from '@nocobase/app-plugin-agents/server/online-agent';
import { afterEach, expect, test, vi } from 'vitest';
import {
  StartupEvaluation,
  parseStartupEvaluation,
  startupEvaluations,
} from '../../server/providers/support-agents/eval-startup.js';
import { configureAssistant } from '../../server/providers/support-agents/assistant.js';
import {
  MOST_OUTPUT_TOKENS,
  MOST_OUTPUT_TOKENS_INVESTIGATION,
} from '../../server/providers/support-agents/output-limits.js';
import createEvalRuns from '../../database/main/migrations/202611161200_create_support_eval_runs.js';
import createEvalJobs from '../../database/main/migrations/202611190200_create_support_eval_jobs.js';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const cleanup of cleanups.splice(0)) await cleanup();
});
async function fixture() {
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
  const generate = vi.fn<
    (
      request: Parameters<Agents['models']['gateway']['generate']>[0],
    ) => Promise<{ text: string }>
  >(async () => ({ text: '{}' }));
  const catalog = vi.fn(async () => ({
    services: [
      {
        name: 'deepseek',
        title: 'DeepSeek',
        provider: 'deepseek',
        models: [{ value: 'deepseek-chat', label: 'DeepSeek' }],
      },
    ],
  }));
  const onlineAgent = {
    configurator: new OnlineAgentConfigurator(),
  } as OnlineAgentService;
  configureAssistant(onlineAgent, database, () => {
    throw new Error('No tools');
  });
  const agents = {
    models: { gateway: { generate, catalog } },
    onlineAgent,
  } as unknown as Agents;
  const log = vi.fn();
  return { agents, connection, log, generate, catalog };
}
test('disabled by default and off makes no reads or calls', async () => {
  const evaluation = new StartupEvaluation();
  await evaluation.start('off', {} as never);
  await evaluation.start('', {} as never);
  expect(parseStartupEvaluation('off')).toEqual({ mode: 'off' });
});

const failedCaseIds = [
  'investigation-known-defect',
  'investigation-stale-still-avoid',
  'known-bug-linked-issue',
  'no-company-no-task',
];
test('four explicit synthetic cases run exactly 12 times and export diagnostics without response logs or database bodies', async () => {
  const deps = await fixture();
  const dir = await mkdtemp(join(tmpdir(), 'eval-startup-'));
  cleanups.push(() => rm(dir, { recursive: true, force: true }));
  deps.generate.mockResolvedValue({
    text: '{"note":7,"summary":"diagnostic-only-output"}',
  });
  await new StartupEvaluation().start(
    `run=diagnostic;runs=3;model=deepseek/deepseek-chat;sets=reply-draft,assistant,investigation;cases=${failedCaseIds.join(',')};diagnostics=synthetic`,
    { ...deps, diagnosticsDir: dir },
  );
  expect(deps.generate).toHaveBeenCalledTimes(12);
  const files = await readdir(dir);
  expect(files).toHaveLength(1);
  const lines = (await readFile(join(dir, files[0]), 'utf8'))
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  expect(lines).toHaveLength(12);
  expect([...new Set(lines.map((line) => line.caseId))]).toEqual(failedCaseIds);
  for (const line of lines) {
    expect(line).toMatchObject({
      attempt: expect.any(Number),
      response: '{"note":7,"summary":"diagnostic-only-output"}',
      inputHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
      requestHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
      metadata: {
        skillHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
        evalSetHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
      },
      finishReason: null,
      usage: null,
    });
    expect(line.input.id).toBe(line.caseId);
    // As much room as the product gives the capability: an investigation has more.
    expect(line.request.maxOutputTokens).toBe(
      line.file === 'ticket-investigation.json'
        ? MOST_OUTPUT_TOKENS_INVESTIGATION
        : MOST_OUTPUT_TOKENS,
    );
    expect(line.request.model).toEqual({
      modelService: 'deepseek',
      model: 'deepseek-chat',
    });
  }
  expect(
    lines
      .filter((line) => line.file === 'ticket-investigation.json')
      .every(
        (line) =>
          line.parse.stage === 'schema' &&
          line.parse.errors[0].path[0] === 'note',
      ),
  ).toBe(true);
  expect(JSON.stringify(deps.log.mock.calls)).not.toContain(
    'diagnostic-only-output',
  );
  const rows = await deps.connection.query
    .selectFrom('supportEvalRuns')
    .selectAll()
    .execute();
  expect(rows.map((row) => row.evalSet)).toEqual([
    'reply-draft',
    'ticket-investigation',
  ]);
  expect(rows.map((row) => row.cases)).toEqual([2, 2]);
  expect(JSON.stringify(rows)).not.toContain('diagnostic-only-output');
  for (const row of rows)
    expect(
      JSON.parse(String(row.outcomes)).map((one: { id: string }) => one.id),
    ).toEqual(
      failedCaseIds.slice(
        row.evalSet === 'reply-draft' ? 0 : 2,
        row.evalSet === 'reply-draft' ? 2 : 4,
      ),
    );
});

test.each([
  'unknown',
  'investigation-known-defect,unknown',
  'investigation-known-defect,investigation-known-defect',
  '../known',
  '',
  'known-bug-linked-issue, no-company-no-task',
])(
  'invalid case whitelist %j calls no model and saves nothing',
  async (cases) => {
    const deps = await fixture();
    await new StartupEvaluation().start(
      `run=invalid;runs=3;model=deepseek/deepseek-chat;sets=reply-draft,investigation;cases=${cases};diagnostics=synthetic`,
      deps,
    );
    expect(deps.generate).not.toHaveBeenCalled();
    expect(
      await deps.connection.query
        .selectFrom('supportEvalRuns')
        .selectAll()
        .execute(),
    ).toEqual([]);
    expect(deps.log).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'unverified' }),
      'support-eval-failed',
    );
  },
);

test('case id from an unselected set is rejected before calls', async () => {
  const deps = await fixture();
  await new StartupEvaluation().start(
    'run=invalid;runs=3;model=deepseek/deepseek-chat;sets=assistant;cases=investigation-known-defect',
    deps,
  );
  expect(deps.generate).not.toHaveBeenCalled();
});

test('partial diagnostics survive an unavailable model without exposing provider errors or retrying', async () => {
  const deps = await fixture();
  const dir = await mkdtemp(join(tmpdir(), 'eval-partial-'));
  cleanups.push(() => rm(dir, { recursive: true, force: true }));
  deps.generate
    .mockResolvedValueOnce({ text: 'first-partial-response' })
    .mockRejectedValue(
      Object.assign(new Error('private-provider-secret'), { code: 'auth' }),
    );
  await new StartupEvaluation().start(
    'run=partial;runs=3;model=deepseek/deepseek-chat;sets=investigation;cases=known-bug-linked-issue;diagnostics=synthetic',
    { ...deps, diagnosticsDir: dir },
  );
  expect(deps.generate).toHaveBeenCalledTimes(2);
  const [file] = await readdir(dir);
  const contents = await readFile(join(dir, file), 'utf8');
  const lines = contents
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  expect(lines).toHaveLength(2);
  expect(lines[0]).toMatchObject({
    response: 'first-partial-response',
    parse: { stage: 'json' },
  });
  expect(lines[1]).toMatchObject({
    response: null,
    parse: { stage: 'generation' },
  });
  expect(contents + JSON.stringify(deps.log.mock.calls)).not.toContain(
    'private-provider-secret',
  );
  const row = await deps.connection.query
    .selectFrom('supportEvalRuns')
    .selectAll()
    .executeTakeFirstOrThrow();
  expect(row.status).toBe('unverified');
  expect(JSON.parse(String(row.outcomes))[0].attempts[2].notRun).toBe(true);
});
test('strict parsing rejects implicit model runs and malformed options', () => {
  for (const value of [
    'true',
    'run=a;runs=0;model=x/y;sets=all',
    'run=a;runs=3;model=x;sets=all',
    'run=a;runs=11;model=x/y;sets=all',
    'run=a;runs=3;model=x/y;sets=none',
  ])
    expect(() => parseStartupEvaluation(value)).toThrow();
  expect(
    parseStartupEvaluation(
      'run=baseline-1;runs=3;model=deepseek/deepseek-chat;sets=all',
    ),
  ).toMatchObject({
    mode: 'run',
    runs: 3,
    model: { modelService: 'deepseek', model: 'deepseek-chat' },
    sets: 'all',
  });
  for (const { name } of startupEvaluations)
    expect(
      parseStartupEvaluation(`run=single;runs=1;model=x/y;sets=${name}`),
    ).toMatchObject({ sets: [name] });
});
test.each([
  '',
  'none',
  'all,assistant',
  'assistant,all',
  'assistant,assistant',
  'assistant,unknown',
  'Assistant',
  'reply-draft, assistant',
  ',assistant',
  'assistant,',
  'assistant,,reply-draft',
  '../assistant',
])('invalid selection %j fails before reads or model calls', async (sets) => {
  const value = `run=invalid;runs=3;model=deepseek/deepseek-chat;sets=${sets}`;
  expect(() => parseStartupEvaluation(value)).toThrow('INVALID_EVAL_STARTUP');
  const deps = await fixture();
  const read = vi.spyOn(deps.connection, 'query', 'get');
  await new StartupEvaluation().start(value, deps);
  expect(deps.catalog).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
  expect(deps.generate).not.toHaveBeenCalled();
  expect(deps.log).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ phase: 'configuration', status: 'unverified' }),
    'support-eval-failed',
  );
});
test.each([
  ['assistant', ['assistant'], 11, 0],
  ['reply-draft,assistant', ['reply-draft', 'assistant'], 32, 0],
  [
    'assistant,investigation,reply-draft',
    ['reply-draft', 'assistant', 'investigation'],
    43,
    11,
  ],
])(
  'selection %s loads and runs only the requested sets',
  async (sets, names, cases, investigations) => {
    const deps = await fixture();
    expect(
      parseStartupEvaluation(
        `run=selected;runs=3;model=deepseek/deepseek-chat;sets=${sets}`,
      ),
    ).toMatchObject({ sets: sets.split(',') });
    const excluded = startupEvaluations.filter(
      (item) => !names.includes(item.name),
    );
    const loads = excluded.map((item) =>
      vi
        .spyOn(item, 'load')
        .mockRejectedValue(new Error('Unselected fixture read')),
    );
    const runs = excluded.map((item) =>
      vi
        .spyOn(item, 'run')
        .mockRejectedValue(new Error('Unselected evaluator run')),
    );
    await new StartupEvaluation().start(
      `run=selected;runs=3;model=deepseek/deepseek-chat;sets=${sets}`,
      deps,
    );
    for (const spy of [...loads, ...runs]) expect(spy).not.toHaveBeenCalled();
    expect(deps.generate).toHaveBeenCalledTimes(cases * 3);
    expect(
      deps.generate.mock.calls.every(
        ([request]) =>
          request.model.modelService === 'deepseek' &&
          request.model.model === 'deepseek-chat' &&
          request.source === 'nocosupport.eval',
      ),
    ).toBe(true);
    // Each call has the room the product gives its capability: an investigation's is larger.
    const limits = deps.generate.mock.calls.map(
      ([request]) => request.maxOutputTokens,
    );
    expect(
      limits.filter((limit) => limit === MOST_OUTPUT_TOKENS_INVESTIGATION),
    ).toHaveLength(investigations * 3);
    expect(limits.filter((limit) => limit === MOST_OUTPUT_TOKENS)).toHaveLength(
      (cases - investigations) * 3,
    );
    const catalog = deps.log.mock.calls.find(
      ([, event]) => event === 'support-eval-catalog',
    )![0];
    expect(
      catalog.evaluations.map((item: { name: string }) => item.name),
    ).toEqual(names);
    const reports = deps.log.mock.calls.filter(
      ([, event]) => event === 'support-eval-report',
    );
    expect(reports.map(([data]) => data.evaluation)).toEqual(names);
    expect(reports.every(([data]) => data.report.runs === 3)).toBe(true);
    const records = await deps.connection.query
      .selectFrom('supportEvalRuns')
      .select(['evalSet', 'environment', 'runs'])
      .execute();
    expect(records.map((row) => row.evalSet).sort()).toEqual(
      startupEvaluations
        .filter((item) => names.includes(item.name))
        .map((item) => item.evalSet)
        .sort(),
    );
    for (const record of records)
      expect(record).toMatchObject({
        environment: 'startup:selected',
        runs: 3,
      });
    expect(
      deps.log.mock.calls.filter(([, event]) => event === 'support-eval-case'),
    ).toHaveLength(cases);
    expect(deps.log).toHaveBeenLastCalledWith(
      { id: 'selected', mode: 'run' },
      'support-eval-done',
    );
  },
);
test('probe records the four fixture sets, the separate investigation set and actual catalog with zero generation, once per instance', async () => {
  const deps = await fixture();
  const evaluation = new StartupEvaluation();
  await Promise.all([
    evaluation.start('probe', deps),
    evaluation.start('probe', deps),
  ]);
  expect(deps.generate).not.toHaveBeenCalled();
  expect(deps.catalog).toHaveBeenCalledTimes(1);
  const [data, event] = deps.log.mock.calls[0]!;
  expect(event).toBe('support-eval-catalog');
  // The summary's set went into the next step's when the two became one answer, and the follow-up's into the reply
  // draft's when the draft took over what it wrote.
  expect(data.evaluations).toHaveLength(5);
  expect(
    data.evaluations.reduce(
      (sum: number, item: { cases: number }) => sum + item.cases,
      0,
    ),
  ).toBe(83);
  for (const item of data.evaluations)
    expect(item).toMatchObject({
      skillHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
      evalSetHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
    });
  expect(data.catalog.services[0].name).toBe('deepseek');
  expect(deps.log).toHaveBeenLastCalledWith(
    { id: 'probe', mode: 'probe', modelCalls: 0 },
    'support-eval-done',
  );
  expect(
    await deps.connection.query
      .selectFrom('supportSettings')
      .selectAll()
      .execute(),
  ).toEqual([]);
});
test('run reuses the four fixture evaluators and the separate investigation evaluator and emits summaries and case attempts', async () => {
  const deps = await fixture();
  await new StartupEvaluation().start(
    'run=local;runs=1;model=deepseek/deepseek-chat;sets=all',
    deps,
  );
  expect(deps.generate).toHaveBeenCalledTimes(83);
  expect(
    deps.log.mock.calls.filter(([, event]) => event === 'support-eval-report'),
  ).toHaveLength(5);
  expect(
    deps.log.mock.calls.filter(([, event]) => event === 'support-eval-case'),
  ).toHaveLength(83);
  expect(deps.log).toHaveBeenLastCalledWith(
    { id: 'local', mode: 'run' },
    'support-eval-done',
  );
  // Each set's result is kept for the Evaluations page, under this installation's run id.
  const rows = await deps.connection.query
    .selectFrom('supportEvalRuns')
    .selectAll()
    .execute();
  expect(rows.map((row) => row.evalSet).sort()).toEqual([
    'reply-draft',
    'ticket-assistant',
    'ticket-brief',
    'ticket-investigation',
    'ticket-triage',
  ]);
  for (const row of rows)
    expect(row).toMatchObject({
      environment: 'startup:local',
      model: 'deepseek/deepseek-chat',
      runs: 1,
      minPass: 80,
    });
});
test('missing offered model fails before generation and errors never expose messages', async () => {
  const deps = await fixture();
  await new StartupEvaluation().start(
    'run=local;runs=3;model=absent/model;sets=all',
    deps,
  );
  expect(deps.generate).not.toHaveBeenCalled();
  expect(deps.log).toHaveBeenLastCalledWith(
    expect.objectContaining({ status: 'unverified' }),
    'support-eval-failed',
  );
  deps.catalog.mockRejectedValue(new Error('secret-provider-message'));
  await new StartupEvaluation().start('probe', deps);
  expect(JSON.stringify(deps.log.mock.calls)).not.toContain(
    'secret-provider-message',
  );
});

test('model configuration failures stop the suite without a done event or a provider error', async () => {
  const deps = await fixture();
  deps.generate.mockRejectedValue(
    Object.assign(new Error('private-provider-error'), { code: 'auth' }),
  );
  await new StartupEvaluation().start(
    'run=local;runs=3;model=deepseek/deepseek-chat;sets=all',
    deps,
  );
  expect(deps.generate).toHaveBeenCalledTimes(1);
  expect(deps.log).toHaveBeenLastCalledWith(
    expect.objectContaining({
      status: 'unverified',
      phase: 'generation',
      reason: 'EVAL_MODEL_UNAVAILABLE',
    }),
    'support-eval-failed',
  );
  expect(JSON.stringify(deps.log.mock.calls)).not.toContain(
    'private-provider-error',
  );
  expect(
    deps.log.mock.calls.some(([, event]) => event === 'support-eval-done'),
  ).toBe(false);
  // The set it stopped in is kept as unverified, its attempts marked as not run.
  const [row, ...others] = await deps.connection.query
    .selectFrom('supportEvalRuns')
    .selectAll()
    .execute();
  expect(others).toEqual([]);
  expect(row).toMatchObject({
    evalSet: 'ticket-triage',
    status: 'unverified',
    failureCode: 'EVAL_MODEL_UNAVAILABLE',
    passAll: null,
    passOnce: null,
  });
  const outcomes = JSON.parse(String(row!.outcomes));
  expect(outcomes[0].attempts).toEqual([
    { attempt: 1, problems: [], notRun: true },
    { attempt: 2, problems: [], notRun: true },
    { attempt: 3, problems: [], notRun: true },
  ]);
});
