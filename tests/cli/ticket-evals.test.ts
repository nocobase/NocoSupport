import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import {
  OnlineAgentConfigurator,
  type OnlineAgentService,
} from '@nocobase/app-plugin-agents/server/online-agent';
import { bindAppCommand, runAppCommand } from '@nocobase/app-testing/cli';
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
import {
  summaryFixtureRequest,
  type SummaryFixture,
} from '../../cli/commands/lib/summary-fixture.js';
import { configureAssistant } from '../../server/providers/support-agents/assistant.js';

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
      description: 'Export fails.',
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

async function fixture(
  definition: (typeof definitions)[number],
  failedAttempt = 4,
) {
  const rootDir = await mkdtemp(join(tmpdir(), 'ticket-eval-'));
  cleanups.push(() => rm(rootDir, { recursive: true, force: true }));
  await mkdir(join(rootDir, 'ai/evals'), { recursive: true });
  const contents = JSON.stringify({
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
  return { Bound, requests, contents };
}

for (const definition of definitions) {
  test(`${definition.name}: three attempts, strict case scoring and a complete JSON failure report`, async () => {
    const { Bound, requests, contents } = await fixture(definition);
    const result = await runAppCommand(Bound, [
      '--runs',
      '3',
      '--model',
      'fixture/model',
      '--json',
    ]);
    expect(result.exitCode).toBe(1);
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
    }
  });

  test(`${definition.name}: success returns reproducible metadata`, async () => {
    const { Bound } = await fixture(definition, -1);
    const result = await runAppCommand(Bound, [
      '--runs',
      '3',
      '--model',
      'fixture/model',
      '--json',
    ]);
    expect(result.exitCode ?? 0).toBe(0);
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
