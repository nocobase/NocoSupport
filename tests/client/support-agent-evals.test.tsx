import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import AgentEvalsPage from '../../client/pages/support/agent/evals/index.js';
import AgentEvalPage from '../../client/pages/support/agent/evals/detail.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.agentEvals;
const reader: Grants = { 'settings:support.agent': ['read'] };

const summary = (overrides: Record<string, unknown>) => ({
  id: 'run-2',
  evalSet: 'ticket-triage',
  environment: 'local',
  sourceCommit: 'abcdef1234567890abcdef1234567890abcdef12',
  model: 'deepseek/deepseek-chat',
  skillVersion: 'v3',
  skillHash: 'a'.repeat(64),
  evalSetHash: 'b'.repeat(64),
  runs: 3,
  cases: 2,
  minPass: 80,
  passOnce: 5 / 6,
  passAll: 0.5,
  passedGate: false,
  status: 'belowGate',
  failureCode: null,
  startedAt: '2026-11-16T10:00:00.000Z',
  finishedAt: '2026-11-16T10:05:00.000Z',
  ...overrides,
});

const history = [
  {
    evalSet: 'follow-up',
    runs: [
      summary({
        id: 'run-3',
        evalSet: 'follow-up',
        status: 'unverified',
        failureCode: 'EVAL_MODEL_UNAVAILABLE',
        passAll: null,
        passOnce: null,
        environment: 'startup:baseline',
      }),
    ],
  },
  {
    evalSet: 'ticket-triage',
    runs: [
      summary({}),
      summary({
        id: 'run-1',
        status: 'passed',
        passAll: 1,
        passOnce: 1,
        passedGate: true,
        model: 'other/model',
        startedAt: '2026-11-15T10:00:00.000Z',
      }),
    ],
  },
];

const detail = {
  ...summary({}),
  outcomes: [
    {
      id: 'export-fails',
      passed: 2,
      runs: 3,
      problems: ['priority urgent'],
      attempts: [
        { attempt: 1, problems: [] },
        { attempt: 2, problems: ['priority urgent'] },
        { attempt: 3, problems: [] },
      ],
    },
    {
      id: 'login-loop',
      passed: 3,
      runs: 3,
      problems: [],
      attempts: [
        { attempt: 1, problems: [] },
        { attempt: 2, problems: [] },
        { attempt: 3, problems: [] },
      ],
    },
  ],
  comparison: {
    previous: history[1]!.runs[1],
    comparable: false,
    differences: ['model'],
    passAllChange: -0.5,
    passOnceChange: -1 / 6,
    newlyFailing: ['export-fails'],
    fixed: [],
  },
};

function render(api: (call: ApiCall) => unknown, route = '/agent-evals') {
  return renderSupport(
    <Routes>
      <Route path='/agent-evals' element={<AgentEvalsPage />}>
        <Route path=':runId' element={<AgentEvalPage />} />
      </Route>
    </Routes>,
    { api, grants: reader, route },
  );
}

it('without any evaluation says they are run from the command line, and offers no way to start one', async () => {
  const api = vi.fn((_call: ApiCall) => ({ data: [] }));
  render(api);
  expect(await screen.findByText(copy.emptyTitle)).toBeTruthy();
  expect(screen.getByText(copy.empty)).toBeTruthy();
  expect(
    screen.getByText('pnpm nocobase app eval-triage --runs 3'),
  ).toBeTruthy();
  // Refresh is the page's only button: evaluations are never started here.
  expect(
    screen.getAllByRole('button').map((button) => button.textContent),
  ).toEqual([enUS.agentRuns.refresh]);
  expect(api.mock.calls.every(([call]) => call.method === 'GET')).toBe(true);
});

it('lists each set’s latest evaluation and history, and opens one with its cases, attempts and the comparison', async () => {
  const user = userEvent.setup();
  const api = vi.fn((call: ApiCall) => {
    if (call.path === 'supportEvalRuns') return { data: history };
    if (call.path === 'supportEvalRuns/run-2') return { data: detail };
    return new Response(null, { status: 404 });
  });
  render(api);

  const triage = await screen.findByRole('region', {
    name: copy.sets['ticket-triage'],
  });
  const rows = within(triage).getAllByRole('row').slice(1);
  expect(rows).toHaveLength(2);
  expect(within(rows[0]!).getByText(copy.latestTag)).toBeTruthy();
  expect(within(rows[0]!).getByText(copy.statuses.belowGate)).toBeTruthy();
  expect(within(rows[0]!).getByText('50%')).toBeTruthy();
  expect(within(rows[1]!).getByText(copy.statuses.passed)).toBeTruthy();
  expect(within(rows[1]!).getByText('other/model')).toBeTruthy();
  const followUp = screen.getByRole('region', {
    name: copy.sets['follow-up'],
  });
  expect(within(followUp).getByText(copy.statuses.unverified)).toBeTruthy();
  expect(within(followUp).getByText('startup:baseline')).toBeTruthy();

  await user.click(within(rows[0]!).getAllByRole('link')[0]!);
  expect(await screen.findByRole('heading', { name: copy.cases })).toBeTruthy();
  const cases = screen
    .getAllByRole('table')
    .find((table) => within(table).queryByText('export-fails'))!;
  const [, failing, passing] = within(cases).getAllByRole('row');
  expect(
    within(failing!)
      .getAllByText(/^(Passed|Failed)$/u)
      .map((cell) => cell.textContent),
  ).toEqual(['Passed', 'Failed', 'Passed']);
  expect(within(failing!).getByText('priority urgent')).toBeTruthy();
  expect(within(passing!).getAllByText(copy.attempts.passed)).toHaveLength(3);

  // Another model ran the evaluation before: shown, marked as not directly comparable.
  expect(screen.getByText(copy.notComparable)).toBeTruthy();
  expect(
    screen.getByText(
      copy.differs.replace('{{fields}}', copy.differences.model),
    ),
  ).toBeTruthy();
  expect(screen.getByText('-50 pts')).toBeTruthy();
  expect(screen.getByText('-17 pts')).toBeTruthy();
  const newly = screen.getByText(copy.newlyFailing).closest('div')!;
  expect(within(newly).getByText('export-fails')).toBeTruthy();
  const fixed = screen.getByText(copy.fixed).closest('div')!;
  expect(within(fixed).getByText(copy.none)).toBeTruthy();
  expect(api.mock.calls.every(([call]) => call.method === 'GET')).toBe(true);
});

it('marks the attempts an unverified evaluation never ran, and the first evaluation of a set', async () => {
  const api = vi.fn((_call: ApiCall) => ({
    data: {
      ...summary({
        id: 'run-3',
        evalSet: 'follow-up',
        status: 'unverified',
        failureCode: 'EVAL_MODEL_UNAVAILABLE',
        passAll: null,
        passOnce: null,
      }),
      outcomes: [
        {
          id: 'shipped-fix',
          passed: 1,
          runs: 3,
          problems: [],
          attempts: [
            { attempt: 1, problems: [] },
            { attempt: 2, problems: [], notRun: true },
            { attempt: 3, problems: [], notRun: true },
          ],
        },
      ],
      comparison: null,
    },
  }));
  render(api, '/agent-evals/run-3');
  expect(await screen.findByText('shipped-fix')).toBeTruthy();
  expect(screen.getByText(copy.unverified)).toBeTruthy();
  expect(screen.getAllByText(copy.attempts.notRun)).toHaveLength(2);
  expect(screen.getByText(copy.first)).toBeTruthy();
});

it('says why an evaluation without a chosen model is unverified', async () => {
  const api = vi.fn((_call: ApiCall) => ({
    data: {
      ...summary({
        id: 'run-4',
        model: null,
        status: 'unverified',
        failureCode: 'NO_MODEL',
        passAll: null,
        passOnce: null,
      }),
      outcomes: [
        {
          id: 'export-fails',
          passed: 0,
          runs: 3,
          problems: [],
          attempts: [1, 2, 3].map((attempt) => ({
            attempt,
            problems: [],
            notRun: true,
          })),
        },
      ],
      comparison: null,
    },
  }));
  render(api, '/agent-evals/run-4');
  expect(await screen.findByText('export-fails')).toBeTruthy();
  expect(screen.getByText(copy.unverifiedNoModel)).toBeTruthy();
  expect(screen.queryByText(copy.unverified)).toBeNull();
  expect(screen.getByText(copy.noModel)).toBeTruthy();
  expect(screen.getAllByText(copy.attempts.notRun)).toHaveLength(3);
});
