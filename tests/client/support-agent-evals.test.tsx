import type { ApiCall } from '@nocobase/app-testing/client';
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { capabilityOfSkill } from '../../client/pages/support/agent/capabilities.js';
import AgentEvalsPage from '../../client/pages/support/agent/evals/index.js';
import AgentEvalPage from '../../client/pages/support/agent/evals/detail.js';
import EvalSetHistoryDrawer from '../../client/pages/support/agent/evals/history-drawer.js';
import EvalSetHistoryPage from '../../client/pages/support/agent/evals/history.js';
import EvalRunDrawer from '../../client/pages/support/agent/evals/run-drawer.js';
import RunEvalDialog from '../../client/pages/support/agent/evals/run.js';
import EvalSetPage from '../../client/pages/support/agent/evals/set.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';
import { expectFailureAbove } from '../helpers/form-failure.js';
import { hintOf } from '../helpers/hint.js';

afterEach(cleanup);

const copy = enUS.agentEvals;
const reader: Grants = { 'resource:support.agent': ['read'] };
const evaluator: Grants = { 'resource:support.agent': ['read', 'evaluate'] };

const setInfo = (evalSet: string, cases: number) => ({
  evalSet,
  file: `${evalSet}.json`,
  skill: evalSet,
  cases,
  evalSetHash: 'c'.repeat(64),
  skillHash: 'd'.repeat(64),
  skillVersion: 'shipped',
});
const catalog = [
  setInfo('ticket-triage', 10),
  {
    ...setInfo('auto-reply', 4),
    withSkills: [{ skill: 'customer-voice', version: 'v3' }],
  },
];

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
    evalSet: 'auto-reply',
    runs: [
      summary({
        id: 'run-3',
        evalSet: 'auto-reply',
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

function render(
  api: (call: ApiCall) => unknown,
  route = '/agent-evals',
  grants: Grants = reader,
) {
  return renderSupport(
    <Routes>
      <Route path='/agent-evals' element={<AgentEvalsPage />}>
        <Route path='run' element={<RunEvalDialog />} />
        <Route path='sets/:evalSet' element={<EvalSetPage />} />
        <Route path='sets/:evalSet/history' element={<EvalSetHistoryPage />} />
        <Route path='history/:evalSet' element={<EvalSetHistoryDrawer />}>
          <Route path='runs/:runId' element={<EvalRunDrawer />} />
        </Route>
        <Route path='runs/:runId' element={<EvalRunDrawer />} />
        <Route path=':runId' element={<AgentEvalPage />} />
      </Route>
    </Routes>,
    { api, grants, route },
  );
}

/** The page's own reads: the sets, nothing under way and the given history. */
function page(
  runs: unknown[],
  more: (call: ApiCall) => unknown = () => new Response(null, { status: 404 }),
) {
  return (call: ApiCall) =>
    call.method === 'GET' && call.path === 'supportEvalRuns'
      ? { data: runs }
      : call.method === 'GET' && call.path === 'supportEvalSets'
        ? { data: catalog }
        : call.method === 'GET' && call.path === 'supportEvalJobs'
          ? { data: [] }
          : call.method === 'GET' && call.path === 'supportAgentSkills'
            ? {
                data: [
                  { slug: 'ticket-triage', skillId: 'sk-1', name: 'Triage' },
                ],
              }
            : more(call);
}

it('finds the capability a skill belongs to: one of two it may follow, and none for a skill no capability follows', () => {
  expect(capabilityOfSkill('ticket-grouping')).toBe('grouping');
  expect(capabilityOfSkill('group-brief')).toBe('grouping');
  expect(capabilityOfSkill('ticket-assistant')).toBe('assistant');
  // Read after the skills that write to a customer: no one capability's.
  expect(capabilityOfSkill('customer-voice')).toBeUndefined();
  expect(capabilityOfSkill('no-such-skill')).toBeUndefined();
});

it('says what each set checks, and offers a reader no way to start one', async () => {
  const api = vi.fn(page([]));
  render(api);
  expect(await screen.findByText(copy.emptyTitle)).toBeTruthy();
  expect(screen.getByText(copy.empty)).toBeTruthy();
  expect(
    screen.getByText('pnpm nocobase app eval-triage --runs 3'),
  ).toBeTruthy();
  // Every set the application ships, evaluated or not, with what it evaluates and checks.
  const triage = screen.getByRole('region', {
    name: copy.sets['ticket-triage'],
  });
  expect(
    within(triage).getByText(copy.setTexts['ticket-triage'].checks),
  ).toBeTruthy();
  // The capability its skill belongs to, by the name Agent settings gives it.
  expect(within(triage).getByText(enUS.agentSettings.triage)).toBeTruthy();
  expect(within(triage).getByText('10 cases')).toBeTruthy();
  // The skill it evaluates, opening in a drawer as the skill library shows it, with the version an evaluation would use now.
  expect(
    within(triage).getByRole('link', { name: 'Triage' }).getAttribute('href'),
  ).toBe('/agent-evals/skills/sk-1');
  expect(within(triage).getByText(copy.notEvaluated)).toBeTruthy();
  // A skill read after it is evaluated with it, so its card names both.
  expect(triage.querySelector('[data-eval-with-skill]')).toBeNull();
  const reply = screen.getByRole('region', { name: copy.sets['auto-reply'] });
  expect(
    reply.querySelector('[data-eval-with-skill="customer-voice"]')?.textContent,
  ).toMatch(/customer-voice.*v3/u);
  // The number of cases opens them, in a drawer.
  expect(
    within(triage).getByRole('link', { name: '10 cases' }).getAttribute('href'),
  ).toBe('/agent-evals/cases/ticket-triage');
  // The page has no button for a reader: only whoever may evaluate starts one.
  expect(screen.queryAllByRole('button')).toEqual([]);
  expect(api.mock.calls.every(([call]) => call.method === 'GET')).toBe(true);
  // Come back to, the page reads its evaluations again, with no button to press.
  const reads = (): number =>
    api.mock.calls.filter(([call]) => call.path === 'supportEvalRuns').length;
  const before = reads();
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => {
    expect(reads()).toBeGreaterThan(before);
  });
});

it('starts one set from its card with that set already chosen', async () => {
  const user = userEvent.setup();
  render(
    vi.fn(
      page([], (call) =>
        call.path.startsWith('agents/models')
          ? { data: [] }
          : new Response(null, { status: 404 }),
      ),
    ),
    '/agent-evals',
    evaluator,
  );
  const triage = await screen.findByRole('region', {
    name: copy.sets['ticket-triage'],
  });
  await user.click(within(triage).getByRole('link', { name: copy.runSet }));
  const dialog = await screen.findByRole('dialog', {
    name: copy.runDialog.title,
  });
  expect(
    within(dialog)
      .getAllByRole('checkbox')
      .filter((box) => box.getAttribute('aria-checked') === 'true'),
  ).toHaveLength(1);
  expect(
    within(dialog)
      .getByRole('checkbox', { name: /^ticket-triage/u })
      .getAttribute('aria-checked'),
  ).toBe('true');
});

it('starts with the model the agent uses, as Agent settings has it', async () => {
  const user = userEvent.setup();
  render(
    vi.fn(
      page([], (call) =>
        call.path.startsWith('agents/models')
          ? {
              data: [
                {
                  name: 'fake',
                  models: [
                    { value: 'fake-chat', label: 'Fake service · Fake chat' },
                    { value: 'other', label: 'Fake service · Other chat' },
                  ],
                },
              ],
            }
          : call.path === 'supportSettings/agent'
            ? {
                data: {
                  version: 1,
                  values: { model: { modelService: 'fake', model: 'other' } },
                },
              }
            : new Response(null, { status: 404 }),
      ),
    ),
    '/agent-evals',
    evaluator,
  );
  const triage = await screen.findByRole('region', {
    name: copy.sets['ticket-triage'],
  });
  await user.click(within(triage).getByRole('link', { name: copy.runSet }));
  const dialog = await screen.findByRole('dialog', {
    name: copy.runDialog.title,
  });
  await waitFor(() => {
    expect(
      within(dialog).getByRole('combobox', { name: copy.runDialog.model })
        .textContent,
    ).toContain('Other chat');
  });
  // Nothing more to choose: the set came with the card and the model with the settings, so the dialog already says
  // what starting calls.
  expect(
    within(dialog).getByText(
      copy.runDialog.confirm
        .replace('{{calls}}', '30')
        .replace('{{model}}', 'Fake service · Other chat')
        .replace('{{cases}}', '10')
        .replace('{{runs}}', '3'),
    ),
  ).toBeTruthy();
});

it('lets whoever may evaluate choose sets, a model and attempts, see the calls it makes, and start them', async () => {
  const user = userEvent.setup();
  const api = vi.fn(
    page([], (call) =>
      call.path.startsWith('agents/models')
        ? {
            data: [
              {
                name: 'fake',
                models: [
                  { value: 'fake-chat', label: 'Fake service · Fake chat' },
                ],
              },
            ],
          }
        : call.method === 'POST' && call.path === 'supportEvalJobs'
          ? { data: [] }
          : new Response(null, { status: 404 }),
    ),
  );
  render(api, '/agent-evals', evaluator);
  expect(await screen.findByText(copy.emptyCanRun)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: copy.run }));
  const dialog = await screen.findByRole('dialog', {
    name: copy.runDialog.title,
  });
  // Nothing chosen: starting calls nothing, each part says what it needs, and the dialog says that it is charged.
  expect(within(dialog).getByText(copy.runDialog.cost)).toBeTruthy();
  await user.click(
    within(dialog).getByRole('button', { name: copy.runDialog.start }),
  );
  expect(api.mock.calls.some(([call]) => call.method === 'POST')).toBe(false);
  expect(within(dialog).getByText(copy.runDialog.setsRequired)).toBeTruthy();
  expect(within(dialog).getByText(copy.runDialog.modelRequired)).toBeTruthy();
  expect(
    within(dialog).getByLabelText(`${copy.runDialog.runs}*`),
  ).toHaveProperty('value', '3');

  // Select all and Clear all are both there throughout, each of use only when it would change something: with
  // nothing chosen there is nothing to clear, and with every set chosen nothing left to select.
  const boxes = (): boolean[] =>
    within(dialog)
      .getAllByRole('checkbox')
      .map((box) => box.getAttribute('aria-checked') === 'true');
  const all = within(dialog).getByRole('button', {
    name: copy.runDialog.selectAll,
  });
  const none = within(dialog).getByRole('button', {
    name: copy.runDialog.clearAll,
  });
  expect([all, none].map((button) => button.hasAttribute('disabled'))).toEqual([
    false,
    true,
  ]);
  await user.click(all);
  expect(boxes().every(Boolean)).toBe(true);
  expect([all, none].map((button) => button.hasAttribute('disabled'))).toEqual([
    true,
    false,
  ]);
  await user.click(none);
  expect(boxes().some(Boolean)).toBe(false);

  await user.click(
    within(dialog).getByRole('checkbox', { name: /^ticket-triage/u }),
  );
  await user.click(
    within(dialog).getByRole('checkbox', { name: /^auto-reply/u }),
  );
  await user.click(
    within(dialog).getByRole('combobox', { name: copy.runDialog.model }),
  );
  await user.click(
    await screen.findByRole('option', { name: 'Fake service · Fake chat' }),
  );
  // 14 cases × 3 attempts, on the real model, charged: said in the dialog itself, with no second one to confirm.
  expect(
    within(dialog).getByText(
      copy.runDialog.confirm
        .replace('{{calls}}', '42')
        .replace('{{model}}', 'Fake service · Fake chat')
        .replace('{{cases}}', '14')
        .replace('{{runs}}', '3'),
    ),
  ).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'POST')).toBe(false);
  await user.click(
    within(dialog).getByRole('button', { name: copy.runDialog.start }),
  );
  expect(await screen.findByText(copy.runDialog.started)).toBeTruthy();
  // Started: the dialog closes without asking to discard what was chosen.
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: copy.runDialog.title }),
    ).toBeNull(),
  );
  expect(screen.queryByRole('alertdialog')).toBeNull();
  const post = api.mock.calls.find(([call]) => call.method === 'POST')![0];
  expect(post.path).toBe('supportEvalJobs');
  expect(post.json).toEqual({
    sets: ['ticket-triage', 'auto-reply'],
    model: 'fake/fake-chat',
    runs: 3,
  });
});

it('shows the result of an evaluation that ended before the page ever saw it under way', async () => {
  const user = userEvent.setup();
  let started = false;
  const ended = [
    {
      evalSet: 'ticket-triage',
      runs: [
        summary({
          id: 'job-1',
          status: 'unverified',
          failureCode: 'EVAL_MODEL_UNAVAILABLE',
          passAll: null,
          passOnce: null,
          environment: 'page',
          startedBy: { id: 'u1', name: 'Ada' },
        }),
      ],
    },
  ];
  // The model is unavailable: the server records it unverified at once, so what is under way reads empty throughout.
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'POST' && call.path === 'supportEvalJobs') {
      started = true;
      return { data: [] };
    }
    if (call.path.startsWith('agents/models'))
      return {
        data: [
          {
            name: 'fake',
            models: [{ value: 'fake-chat', label: 'Fake service · Fake chat' }],
          },
        ],
      };
    return page(started ? ended : [])(call);
  });
  render(api, '/agent-evals/run', evaluator);
  const dialog = await screen.findByRole('dialog', {
    name: copy.runDialog.title,
  });
  await user.click(
    within(dialog).getByRole('checkbox', { name: /^ticket-triage/u }),
  );
  await user.click(
    within(dialog).getByRole('combobox', { name: copy.runDialog.model }),
  );
  await user.click(
    await screen.findByRole('option', { name: 'Fake service · Fake chat' }),
  );
  await user.click(
    within(dialog).getByRole('button', { name: copy.runDialog.start }),
  );
  expect(await screen.findByText(copy.runDialog.started)).toBeTruthy();
  const triage = await screen.findByRole('region', {
    name: copy.sets['ticket-triage'],
  });
  expect(
    await within(triage).findByText(copy.statuses.unverified),
  ).toBeTruthy();
  expect(
    within(triage).getByText(copy.failureReasons.EVAL_MODEL_UNAVAILABLE),
  ).toBeTruthy();
  // Where it ran and who started it is the tooltip of when it started, not a column.
  expect(
    within(triage).getByTitle((title) =>
      title.includes(copy.environmentPage.replace('{{name}}', 'Ada')),
    ).tagName,
  ).toBe('A');
});

it('shows the result of an evaluation that ends after the results were read but before what is under way was', async () => {
  const user = userEvent.setup();
  let started = false;
  let ended = false;
  const recorded = [
    {
      evalSet: 'ticket-triage',
      runs: [
        summary({
          id: 'job-1',
          status: 'unverified',
          failureCode: 'EVAL_MODEL_UNAVAILABLE',
          passAll: null,
          passOnce: null,
          environment: 'page',
          startedBy: { id: 'u1', name: 'Ada' },
        }),
      ],
    },
  ];
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'POST' && call.path === 'supportEvalJobs') {
      started = true;
      return { data: [] };
    }
    if (call.path.startsWith('agents/models'))
      return {
        data: [
          {
            name: 'fake',
            models: [{ value: 'fake-chat', label: 'Fake service · Fake chat' }],
          },
        ],
      };
    // The results read at once see none; what is under way answers later, after the evaluation ended and its result
    // was recorded, so it reads empty and the page never sees the evaluation under way.
    if (started && call.method === 'GET' && call.path === 'supportEvalJobs')
      return new Promise((resolve) =>
        setTimeout(() => {
          ended = true;
          resolve({ data: [] });
        }, 50),
      );
    return page(ended ? recorded : [])(call);
  });
  render(api, '/agent-evals/run', evaluator);
  const dialog = await screen.findByRole('dialog', {
    name: copy.runDialog.title,
  });
  await user.click(
    within(dialog).getByRole('checkbox', { name: /^ticket-triage/u }),
  );
  await user.click(
    within(dialog).getByRole('combobox', { name: copy.runDialog.model }),
  );
  await user.click(
    await screen.findByRole('option', { name: 'Fake service · Fake chat' }),
  );
  await user.click(
    within(dialog).getByRole('button', { name: copy.runDialog.start }),
  );
  expect(await screen.findByText(copy.runDialog.started)).toBeTruthy();
  const triage = await screen.findByRole('region', {
    name: copy.sets['ticket-triage'],
  });
  expect(
    await within(triage).findByText(copy.statuses.unverified),
  ).toBeTruthy();
  expect(ended).toBe(true);
});

it('shows the evaluations under way with their progress, and lets only whoever may evaluate cancel one', async () => {
  const job = {
    evalSet: 'ticket-triage',
    id: 'job-1',
    batchId: 'batch-1',
    model: 'fake/fake-chat',
    runs: 3,
    startedBy: { id: 'u1', name: 'Ada' },
    createdAt: '2026-11-18T10:00:00.000Z',
    startedAt: '2026-11-18T10:00:01.000Z',
    done: 6,
    total: 30,
    state: 'running',
  };
  const respond = (call: ApiCall) =>
    call.path === 'supportEvalJobs'
      ? { data: [job] }
      : call.method === 'POST'
        ? { data: { cancelled: true } }
        : page([])(call);
  const api = vi.fn(respond);
  render(api, '/agent-evals', evaluator);
  const panel = await screen.findByLabelText(copy.jobs.title);
  // By the skill its set evaluates, as the set's card is headed.
  expect(within(panel).getByText('ticket-triage')).toBeTruthy();
  expect(within(panel).getByText(copy.jobs.running)).toBeTruthy();
  expect(within(panel).getByText(/6 of 30/u)).toBeTruthy();
  // Its card's button says it is under way, turning, and cannot start it again.
  const triage = screen.getByRole('region', {
    name: copy.sets['ticket-triage'],
  });
  const running = within(triage).getByRole('button', {
    name: copy.runningSet,
  });
  expect(running.hasAttribute('disabled')).toBe(true);
  expect(within(triage).queryByRole('link', { name: copy.runSet })).toBeNull();
  expect(
    within(panel).getByText(
      'fake/fake-chat · 3 attempts per case · started by Ada',
    ),
  ).toBeTruthy();
  await userEvent.click(
    within(panel).getByRole('button', { name: copy.jobs.cancel }),
  );
  // Asked first: nothing is stopped until it is confirmed.
  const ask = await screen.findByRole('alertdialog', {
    name: copy.jobs.confirmTitle.replace('{{skill}}', 'ticket-triage'),
  });
  expect(api.mock.calls.some(([call]) => call.method === 'POST')).toBe(false);
  await userEvent.click(
    within(ask).getByRole('button', { name: copy.jobs.cancel }),
  );
  expect(await screen.findByText(copy.jobs.cancelled)).toBeTruthy();
  expect(api.mock.calls.find(([call]) => call.method === 'POST')![0].path).toBe(
    'supportEvalJobs/ticket-triage/cancel',
  );
  cleanup();

  // A reader sees the progress, without Cancel or Run evaluation.
  render(vi.fn(respond), '/agent-evals', reader);
  const seen = await screen.findByLabelText(copy.jobs.title);
  expect(within(seen).getByText(/6 of 30/u)).toBeTruthy();
  expect(within(seen).queryByRole('button')).toBeNull();
  expect(screen.queryByText(copy.run)).toBeNull();
});

it('cancels every evaluation under way at once, the queued before the one running', async () => {
  const job = (evalSet: string, state: 'running' | 'queued') => ({
    evalSet,
    id: `job-${evalSet}`,
    batchId: 'batch-1',
    model: 'fake/fake-chat',
    runs: 3,
    startedBy: { id: 'u1', name: 'Ada' },
    createdAt: '2026-11-18T10:00:00.000Z',
    startedAt: state === 'running' ? '2026-11-18T10:00:01.000Z' : null,
    done: 0,
    total: 30,
    state,
  });
  const api = vi.fn((call: ApiCall) =>
    call.path === 'supportEvalJobs'
      ? {
          data: [job('ticket-triage', 'running'), job('auto-reply', 'queued')],
        }
      : call.method === 'POST'
        ? { data: { cancelled: true } }
        : page([])(call),
  );
  render(api, '/agent-evals', evaluator);
  const panel = await screen.findByLabelText(copy.jobs.title);
  expect(within(panel).getByText(copy.jobs.queued)).toBeTruthy();
  await userEvent.click(
    within(panel).getByRole('button', { name: copy.jobs.cancelAll }),
  );
  const ask = await screen.findByRole('alertdialog', {
    name: copy.jobs.confirmAllTitle.replace('{{count}}', '2'),
  });
  expect(api.mock.calls.some(([call]) => call.method === 'POST')).toBe(false);
  await userEvent.click(
    within(ask).getByRole('button', { name: copy.jobs.cancelAll }),
  );
  expect(await screen.findByText(copy.jobs.cancelledAll)).toBeTruthy();
  expect(
    api.mock.calls
      .filter(([call]) => call.method === 'POST')
      .map(([call]) => call.path),
  ).toEqual([
    'supportEvalJobs/auto-reply/cancel',
    'supportEvalJobs/ticket-triage/cancel',
  ]);
});

it('shows a set’s cases: each by its id, which opens its whole input, what is expected, and its latest results', async () => {
  const user = userEvent.setup();
  const api = vi.fn((call: ApiCall) =>
    call.path === 'supportEvalSets/ticket-triage'
      ? {
          data: {
            ...setInfo('ticket-triage', 2),
            shared: {
              languages: { workingLanguage: 'en', customerLanguage: 'en' },
              tags: [
                {
                  id: 'performance',
                  name: 'Performance',
                  description: 'Slow pages or timeouts',
                },
                { id: 'billing', name: 'Billing' },
              ],
            },
            recentRuns: [summary({})],
            items: [
              {
                id: 'export-fails',
                input: {
                  title: 'Export fails for every user',
                  description: 'All exports time out.',
                },
                expect: {
                  priority: ['urgent', 'high'],
                  mustSay: [['export', 'timeout']],
                  answerable: false,
                },
                results: ['failed'],
              },
              {
                id: 'new-case',
                input: { title: 'A case added since' },
                expect: {},
                results: [null],
              },
            ],
          },
        }
      : page([])(call),
  );
  render(api, '/agent-evals/sets/ticket-triage');
  const first = await screen.findByRole('listitem', { name: 'export-fails' });
  // A case reads as its id alone; the id opens its whole input.
  expect(within(first).queryByText(/Export fails for every user/u)).toBeNull();
  await user.click(
    within(first).getByRole('button', { name: copy.setPage.showInput }),
  );
  expect(within(first).getByText(/Export fails for every user/u)).toBeTruthy();
  expect(
    within(first).getByText(copy.setPage.expectKeys.priority),
  ).toBeTruthy();
  // Each word an expectation names is a tag of its own; alternatives are joined by "or".
  expect(within(first).getByText('urgent')).toBeTruthy();
  expect(within(first).getByText('high')).toBeTruthy();
  const timeout = within(first).getByText('timeout');
  expect(timeout.parentElement!.textContent).toBe('exportortimeout');
  expect(within(first).getByText(copy.setPage.no)).toBeTruthy();
  expect(within(first).getByRole('link', { name: /Failed$/u })).toBeTruthy();
  const added = screen.getByRole('listitem', { name: 'new-case' });
  expect(within(added).getByText(copy.setPage.noExpect)).toBeTruthy();
  expect(
    within(added).getByRole('link', {
      name: new RegExp(`${copy.setPage.notInRun}$`, 'u'),
    }),
  ).toBeTruthy();
  // What every case is also given reads as labelled lines, not JSON.
  await user.click(screen.getByText(copy.setPage.shared));
  expect(
    screen.getAllByText(copy.setPage.sharedKeys.workingLanguage),
  ).toHaveLength(1);
  const tags = screen.getByText(copy.setPage.sharedKeys.tags)
    .nextElementSibling as HTMLElement;
  // A tag is read by its id, as the cases name it; what it is for is its tooltip.
  expect(await hintOf(within(tags).getByText('performance'))).toBe(
    'Performance: Slow pages or timeouts',
  );
  expect(await hintOf(within(tags).getByText('billing'))).toBe('Billing');
  // What the set checks heads its page, as it does its card on the list behind it.
  expect(
    screen.getAllByText(copy.setTexts['ticket-triage'].checks),
  ).toHaveLength(2);
});

it('lists each set’s latest evaluation and history, and opens one with its cases, attempts and the comparison', async () => {
  const user = userEvent.setup();
  const api = vi.fn(
    page(history, (call) =>
      call.path === 'supportEvalRuns/run-2'
        ? { data: detail }
        : new Response(null, { status: 404 }),
    ),
  );
  render(api);

  const triage = await screen.findByRole('region', {
    name: copy.sets['ticket-triage'],
  });
  const rows = within(triage).getAllByRole('row').slice(1);
  expect(rows).toHaveLength(2);
  // The gate is told on the result column's head, not beside the latest rate.
  expect(
    within(triage)
      .getByRole('button', { name: copy.status })
      .getAttribute('aria-description'),
  ).toBe('Passes when at least 80% of cases pass every attempt');
  // The rate that decides the result is the only one in the list, its head saying how it is counted on pointing at
  // its name, with no mark beside it; the single-attempt rate is in an evaluation's details.
  expect(
    within(triage)
      .getByRole('button', { name: copy.passRate })
      .getAttribute('aria-description'),
  ).toBe(copy.passAllHint.replace('{{minPass}}', '80'));
  expect(within(triage).queryByText(copy.passOnce)).toBeNull();
  expect(within(rows[0]!).getAllByRole('cell')[2]!.textContent).toBe('3');
  // Each evaluation names the eval set it ran, by the start of its hash.
  expect(within(rows[0]!).getByText('b'.repeat(12))).toBeTruthy();
  expect(within(rows[0]!).getByText(copy.statuses.belowGate)).toBeTruthy();
  expect(within(rows[0]!).getByText('50%')).toBeTruthy();
  expect(within(rows[1]!).getByText(copy.statuses.passed)).toBeTruthy();
  expect(within(rows[1]!).getByText('other/model')).toBeTruthy();
  const followUp = screen.getByRole('region', {
    name: copy.sets['auto-reply'],
  });
  expect(within(followUp).getByText(copy.statuses.unverified)).toBeTruthy();
  expect(
    within(followUp).getByTitle((title) => title.includes('startup:baseline'))
      .tagName,
  ).toBe('A');

  // An evaluation opens in a drawer over the list, which opens its page in full.
  const open = within(rows[0]!).getAllByRole('link')[0]!;
  expect(open.getAttribute('href')).toBe('/agent-evals/runs/run-2');
  await user.click(open);
  expect(
    await screen.findByRole('heading', {
      name: new RegExp(`^${copy.caseResults}`, 'u'),
    }),
  ).toBeTruthy();
  expect(screen.getByRole('dialog')).toBeTruthy();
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

  // Another model ran the evaluation before: shown, with what differs and that the changes may not be the model's.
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
  const api = vi.fn(
    page([], () => ({
      data: {
        ...summary({
          id: 'run-3',
          evalSet: 'auto-reply',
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
    })),
  );
  render(api, '/agent-evals/run-3');
  expect(await screen.findByText('shipped-fix')).toBeTruthy();
  expect(screen.getByText(copy.unverified)).toBeTruthy();
  expect(screen.getAllByText(copy.attempts.notRun)).toHaveLength(2);
  expect(screen.getByText(copy.first)).toBeTruthy();
});

it('says why an evaluation without a chosen model is unverified', async () => {
  const api = vi.fn(
    page([], () => ({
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
    })),
  );
  render(api, '/agent-evals/run-4');
  expect(await screen.findByText('export-fails')).toBeTruthy();
  expect(screen.getByText(copy.unverifiedNoModel)).toBeTruthy();
  expect(screen.queryByText(copy.unverified)).toBeNull();
  expect(screen.getByText(copy.noModel)).toBeTruthy();
  expect(screen.getAllByText(copy.attempts.notRun)).toHaveLength(3);
});

it("keeps a set's card to its latest evaluations and opens the rest in a drawer, a page at a time", async () => {
  const user = userEvent.setup();
  const run = (index: number) =>
    summary({
      id: `run-${index}`,
      status: 'passed',
      passAll: 1,
      passOnce: 1,
      passedGate: true,
      model: `fake/model-${index}`,
    });
  // The page a call asks for: the client sends a path's query apart from it.
  const pageOf = (call: ApiCall): number =>
    Number((call.query as Record<string, unknown> | undefined)?.page);
  const api = vi.fn(
    page(
      [{ evalSet: 'ticket-triage', runs: [run(7), run(6)], total: 7 }],
      (call) =>
        call.path === 'supportEvalRuns/run-6'
          ? { data: { ...detail, id: 'run-6', comparison: null } }
          : call.path !== 'supportEvalSets/ticket-triage/runs'
            ? new Response(null, { status: 404 })
            : pageOf(call) === 1
              ? {
                  data: [run(7), run(6), run(5)],
                  meta: { page: 1, pageSize: 20, total: 25 },
                }
              : {
                  data: [run(1)],
                  meta: { page: 2, pageSize: 20, total: 25 },
                },
    ),
  );
  render(api);
  const triage = await screen.findByRole('region', {
    name: copy.sets['ticket-triage'],
  });
  // The card lists what the list answered, and says how many there are in all.
  expect(within(triage).getAllByRole('row').slice(1)).toHaveLength(2);
  const all = within(triage).getByRole('link', {
    name: copy.showAllRuns.replace('{{count}}', '7'),
  });
  expect(all.getAttribute('href')).toBe('/agent-evals/history/ticket-triage');

  await user.click(all);
  const drawer = await screen.findByRole('dialog', {
    name: copy.history.title.replace('{{skill}}', 'ticket-triage'),
  });
  // Its first page, read from the set's own history; each evaluation opens over the drawer.
  expect(await within(drawer).findByText('fake/model-5')).toBeTruthy();
  expect(within(drawer).getAllByRole('row').slice(1)).toHaveLength(3);
  expect(
    within(within(drawer).getAllByRole('row')[1]!)
      .getAllByRole('link')[0]!
      .getAttribute('href'),
  ).toBe('/agent-evals/history/ticket-triage/runs/run-7');
  // A row opens its evaluation wherever it is clicked, not only on the time.
  fireEvent.click(within(drawer).getByText('fake/model-6'));
  // The evaluation's drawer stands over the history's, which is then hidden from the accessibility tree.
  await waitFor(() => {
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(2);
  });
  await user.keyboard('{Escape}');
  await waitFor(() => {
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(1);
  });
  // The next page is another read, not what was already here.
  await user.click(within(drawer).getByRole('button', { name: /next page/iu }));
  expect(await within(drawer).findByText('fake/model-1')).toBeTruthy();
  expect(within(drawer).queryByText('fake/model-5')).toBeNull();
  expect(
    api.mock.calls.filter(
      ([call]) => call.path.endsWith('/runs') && pageOf(call) === 2,
    ),
  ).toHaveLength(1);
});

it('says an evaluation that did not start above the fields', async () => {
  const user = userEvent.setup();
  render(
    vi.fn(
      page([], (call) =>
        call.path.startsWith('agents/models')
          ? {
              data: [
                {
                  name: 'deepseek',
                  title: 'DeepSeek',
                  models: [{ value: 'deepseek-chat', label: 'DeepSeek Chat' }],
                },
              ],
            }
          : call.path === 'supportSettings/agent'
            ? {
                data: {
                  version: 1,
                  values: {
                    model: { modelService: 'deepseek', model: 'deepseek-chat' },
                  },
                },
              }
            : call.method === 'POST'
              ? apiError(400)
              : new Response(null, { status: 404 }),
      ),
    ),
    '/agent-evals/run',
    evaluator,
  );
  const dialog = await screen.findByRole('dialog', {
    name: copy.runDialog.title,
  });
  const first = (await within(dialog).findAllByRole('checkbox'))[0]!;
  if (first.getAttribute('aria-checked') !== 'true') await user.click(first);
  await waitFor(() =>
    expect(
      within(dialog).getByRole('combobox', {
        name: new RegExp(copy.runDialog.model),
      }),
    ).toHaveTextContent('DeepSeek Chat'),
  );
  await user.click(
    within(dialog).getByRole('button', { name: copy.runDialog.start }),
  );
  expectFailureAbove(
    await within(dialog).findByText(copy.runDialog.failed),
    first,
  );
});
