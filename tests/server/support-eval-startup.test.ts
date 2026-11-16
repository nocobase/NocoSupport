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
import createEvalRuns from '../../database/main/migrations/202611161200_create_support_eval_runs.js';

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
  ['assistant', ['assistant'], 7],
  ['reply-draft,assistant', ['reply-draft', 'assistant'], 17],
  [
    'assistant,investigation,reply-draft',
    ['reply-draft', 'assistant', 'investigation'],
    22,
  ],
])(
  'selection %s loads and runs only the requested sets',
  async (sets, names, cases) => {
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
          request.maxOutputTokens === 4000 &&
          request.source === 'nocosupport.eval',
      ),
    ).toBe(true);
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
test('probe records six original sets, the separate problem type and investigation sets and actual catalog with zero generation, once per instance', async () => {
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
  expect(data.evaluations).toHaveLength(8);
  expect(
    data.evaluations.reduce(
      (sum: number, item: { cases: number }) => sum + item.cases,
      0,
    ),
  ).toBe(66);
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
test('run reuses six original evaluators and the separate problem type and investigation evaluators and emits summaries and case attempts', async () => {
  const deps = await fixture();
  await new StartupEvaluation().start(
    'run=local;runs=1;model=deepseek/deepseek-chat;sets=all',
    deps,
  );
  expect(deps.generate).toHaveBeenCalledTimes(66);
  expect(
    deps.log.mock.calls.filter(([, event]) => event === 'support-eval-report'),
  ).toHaveLength(8);
  expect(
    deps.log.mock.calls.filter(([, event]) => event === 'support-eval-case'),
  ).toHaveLength(66);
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
    'follow-up',
    'next-step',
    'problem-type',
    'reply-draft',
    'ticket-assistant',
    'ticket-investigation',
    'ticket-summary',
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
