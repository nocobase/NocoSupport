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
} from '../../server/providers/support-agents/eval-startup.js';
import { configureAssistant } from '../../server/providers/support-agents/assistant.js';
import createEvalRuns from '../../database/main/migrations/202611161200_create_support_eval_runs.js';

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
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
  const generate = vi.fn(async () => ({ text: '{}' }));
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
  });
});
test('probe records six original sets and the separate problem type set and actual catalog with zero generation, once per instance', async () => {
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
  expect(data.evaluations).toHaveLength(7);
  expect(
    data.evaluations.reduce(
      (sum: number, item: { cases: number }) => sum + item.cases,
      0,
    ),
  ).toBe(58);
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
test('run reuses six original evaluators and the separate problem type evaluator and emits summaries and case attempts', async () => {
  const deps = await fixture();
  await new StartupEvaluation().start(
    'run=local;runs=1;model=deepseek/deepseek-chat;sets=all',
    deps,
  );
  expect(deps.generate).toHaveBeenCalledTimes(58);
  expect(
    deps.log.mock.calls.filter(([, event]) => event === 'support-eval-report'),
  ).toHaveLength(7);
  expect(
    deps.log.mock.calls.filter(([, event]) => event === 'support-eval-case'),
  ).toHaveLength(58);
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
