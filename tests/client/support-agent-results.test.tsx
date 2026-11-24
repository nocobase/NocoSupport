import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import AgentResultsPage from '../../client/pages/support/agent/results.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.agentResults;
const runs = enUS.agentRuns;
const reader: Grants = { 'settings:support.agent': ['read'] };

const figures = (action: string, values: Record<string, number>) => ({
  action,
  pending: 0,
  accepted: 0,
  edited: 0,
  rejected: 0,
  expired: 0,
  sent: 0,
  ...values,
});
const stats = [
  figures('addTag', { rejected: 1, sent: 3 }),
  figures('setPriority', {}),
  figures('linkTask', { accepted: 3, rejected: 1 }),
  figures('maybeSame', { pending: 2, accepted: 3, rejected: 1 }),
];
const person = { id: 'u-1', name: 'Wang Siqi' };
const groups = [
  {
    id: 'g-1',
    runId: 'run-1',
    theme: 'Export times out',
    reason: 'All spin, then fail with a timeout.',
    describing: false,
    confirmedBy: [person],
    at: '2026-11-21T08:00:00.000Z',
    updatedAt: '2026-11-22T09:00:00.000Z',
    // The latest look to put a ticket in ran on the sixth ticket, by a run that is not the one that made the group.
    lastLook: {
      runId: 'run-9',
      ticket: { id: 't-6', number: 6, title: 'Export keeps turning' },
    },
    tickets: [
      {
        id: 't-3',
        number: 3,
        title: 'Report spins',
        state: 'found',
        decidedBy: null,
        decidedAt: null,
      },
      {
        id: 't-6',
        number: 6,
        title: 'Export keeps turning',
        state: 'person',
        decidedBy: person,
        decidedAt: '2026-11-22T08:00:00.000Z',
      },
      {
        id: 't-2',
        number: 2,
        title: 'Login page spins',
        state: 'out',
        decidedBy: person,
        decidedAt: '2026-11-22T09:00:00.000Z',
      },
    ],
  },
  // A group a person just made by their word: nothing says yet what its tickets share.
  {
    id: 'g-2',
    runId: 'run-3',
    theme: 'Headers garbled',
    reason: '',
    describing: false,
    confirmedBy: [person],
    at: '2026-11-22T08:00:00.000Z',
    updatedAt: '2026-11-22T08:00:00.000Z',
    lastLook: null,
    tickets: [],
  },
  // A group whose tickets changed: what it said spoke of the tickets before.
  {
    id: 'g-3',
    runId: 'run-4',
    theme: 'Task runs twice',
    reason: 'Both run twice since the upgrade.',
    describing: true,
    confirmedBy: [],
    at: '2026-11-20T08:00:00.000Z',
    updatedAt: '2026-11-20T08:00:00.000Z',
    lastLook: null,
    // More tickets than a row names at once, and one taken out, which a row always shows.
    tickets: [
      ...[11, 12, 13, 14, 15, 16, 17].map((number) => ({
        id: `t-${String(number)}`,
        number,
        title: `Runs twice ${String(number)}`,
        state: 'found',
        decidedBy: null,
        decidedAt: null,
      })),
      {
        id: 't-18',
        number: 18,
        title: 'Ran once after all',
        state: 'out',
        decidedBy: person,
        decidedAt: '2026-11-20T09:00:00.000Z',
      },
    ],
  },
];
const answer = (overrides: Record<string, unknown>) => ({
  id: 's-1',
  runId: 'run-2',
  action: 'maybeSame',
  status: 'pending',
  ticket: { id: 't-9', number: 9, title: 'CSV headers garbled' },
  tag: null,
  priority: null,
  group: null,
  other: null,
  reason: '',
  decidedBy: null,
  decidedAt: null,
  createdAt: '2026-11-23T08:00:00.000Z',
  ...overrides,
});
const run = {
  id: 'run-9',
  capability: 'grouping',
  status: 'succeeded',
  ticket: { id: 't-9', number: 9, title: 'CSV headers garbled' },
  authorizedBy: person,
  skillVersion: 'v9',
  failureCode: null,
  result: { groups: [], proposed: 0, doubted: 1, left: true },
  changed: [],
  createdAt: '2026-11-23T08:00:00.000Z',
};

/** Two runs of triage: one a person took a tag and the priority back of, one left as it was set. */
const triageRuns = [
  {
    ...run,
    id: 'run-4',
    capability: 'triage',
    ticket: { id: 't-4', number: 4, title: 'Invoice total is wrong' },
    result: { tags: [], priority: 'urgent', reason: 'Mentions an invoice.' },
    changed: [
      {
        id: 's-4',
        tag: { id: 'tag-1', name: 'Billing', color: 'blue' },
        priority: null,
        reason: 'Mentions an invoice.',
        decidedBy: person,
        decidedAt: '2026-11-22T10:00:00.000Z',
      },
      {
        id: 's-5',
        tag: null,
        priority: 'urgent',
        reason: 'Says production is down.',
        decidedBy: person,
        decidedAt: '2026-11-22T11:00:00.000Z',
      },
    ],
  },
  {
    ...run,
    id: 'run-5',
    capability: 'triage',
    ticket: { id: 't-5', number: 5, title: 'Cannot export' },
    result: { tags: [], priority: 'normal', reason: 'A how-to question.' },
  },
];

/** The page's reads, each list by its own query. */
function resultsApi() {
  return vi.fn((call: ApiCall) => {
    const path = call.path;
    const query = (call.query ?? {}) as Record<string, string>;
    if (path === 'supportAgentStats') return { data: stats };
    if (path === 'supportAgentGroups') {
      // Only the groups a ticket was taken out of, when asked for those.
      const shown =
        query.takenOut === 'true'
          ? groups.filter((group) =>
              group.tickets.some((ticket) => ticket.state === 'out'),
            )
          : groups;
      return { data: shown, meta: { total: shown.length } };
    }
    if (path === 'supportAgentRuns') {
      if (query.capability !== 'triage')
        return {
          data: [{ ...run, capability: query.capability }],
          meta: { total: 1 },
        };
      // Only the runs something was taken back of, when asked for those.
      const shown =
        query.changed === 'true'
          ? triageRuns.filter((one) => one.changed.length)
          : triageRuns;
      return { data: shown, meta: { total: shown.length } };
    }
    if (path === 'supportAgentAnswers') {
      const action = query.action;
      if (action === 'maybeSame')
        return {
          data: [
            answer({
              status: 'accepted',
              other: { id: 't-7', number: 7, title: 'Excel headers garbled' },
              reason: 'Another file format.',
              decidedBy: person,
              decidedAt: '2026-11-23T09:00:00.000Z',
            }),
            answer({
              id: 's-2',
              other: { id: 't-8', number: 8, title: 'Import preview blank' },
              reason: 'Comes and goes.',
            }),
          ],
          meta: { total: 2 },
        };
      throw new Error(`Unexpected answers: ${action}`);
    }
    throw new Error(`Unexpected call: ${call.path}`);
  });
}

const render = (api: ReturnType<typeof resultsApi>, route: string) =>
  renderSupport(
    <Routes>
      <Route path='/agent-settings' element={<p>settings</p>} />
      <Route
        path='/agent-settings/results/:capability'
        element={<AgentResultsPage />}
      />
    </Routes>,
    { api, grants: reader, route },
  );

/** Whether a list was asked for with these filters. */
const asked = (
  api: ReturnType<typeof resultsApi>,
  path: string,
  query: Record<string, string> = {},
) =>
  api.mock.calls.some(
    ([call]) =>
      call.path === path &&
      Object.entries(query).every(
        ([key, value]) =>
          (call.query as Record<string, unknown> | undefined)?.[key] === value,
      ),
  );

it('takes the look for the same problem apart: its figures, its groups with who put a ticket in or took it out, what it doubted with the answers, what was taken out, and its runs', async () => {
  const api = resultsApi();
  render(api, '/agent-settings/results/similar');
  expect(
    await screen.findByRole('heading', {
      name: copy.capabilities.similar.title,
    }),
  ).toBeTruthy();
  // The same sentences as the capability's card: the one row this page is about, with what the look doubted under it.
  expect(
    await screen.findByText(
      '75% kept · 4 grouped, 3 kept, 1 marked not the same problem',
      { exact: false },
    ),
  ).toBeTruthy();
  expect(
    screen.getByText(
      '6 more it was not sure of: 3 the same problem, 1 not, 2 not answered',
    ),
  ).toBeTruthy();
  expect(screen.queryByText(enUS.agentSettings.actions.addTag)).toBeNull();

  // The groups first: every ticket, a link to it, and who said so where a person did.
  const tabs = within(
    screen.getByRole('navigation', { name: copy.capabilities.similar.title }),
  );
  expect(
    tabs
      .getByRole('link', { name: new RegExp(`^${copy.tabs.groups}`, 'u') })
      .getAttribute('aria-current'),
  ).toBe('page');
  // The first two tabs say how many records they hold, each asked for by itself; the runs say none.
  await waitFor(() =>
    expect(
      tabs.getByRole('link', {
        name: new RegExp(`^${copy.tabs.groups}\\s*3$`, 'u'),
      }),
    ).toBeTruthy(),
  );
  expect(
    tabs.getByRole('link', {
      name: new RegExp(`^${copy.tabs.doubted}\\s*\\d+$`, 'u'),
    }),
  ).toBeTruthy();
  expect(tabs.getByRole('link', { name: copy.tabs.runs })).toBeTruthy();
  expect(await screen.findByText('Export times out')).toBeTruthy();
  // The column is when the group last changed. Under it, which ticket the latest look to put one in ran on, and
  // that look's process opened as that ticket's, not the run that made the group. A group whose run is gone says
  // neither.
  expect(
    screen.getByRole('columnheader', { name: copy.updatedAt }),
  ).toBeTruthy();
  expect(
    screen.getByText(copy.lastLook.replace('{{number}}', '#6')),
  ).toBeTruthy();
  const processes = screen.getAllByRole('link', { name: copy.process });
  expect(processes).toHaveLength(1);
  expect(processes[0].getAttribute('href')).toContain(
    '/tickets/everything/t-6/agent-runs/run-9',
  );
  // What a group's tickets share, where it is written; whose word the group is until then; and that it is being
  // written again in place of what was said of the tickets before.
  expect(screen.getByText('All spin, then fail with a timeout.')).toBeTruthy();
  expect(
    screen.getAllByText(
      enUS.ticketAgent.groupConfirmedBy.replace('{{names}}', person.name),
    ),
  ).toHaveLength(1);
  expect(screen.getByText(enUS.ticketAgent.groupDescribing)).toBeTruthy();
  expect(screen.queryByText('Both run twice since the upgrade.')).toBeNull();
  expect(
    screen.getByRole('link', { name: /Report spins/u }).getAttribute('href'),
  ).toContain('/tickets/everything/t-3');
  // Who put a ticket in or took one out, and when: a ticket taken out stays a row of its group, set back and after
  // those that stand in it, and has no tab of its own.
  expect(
    screen.getByText(copy.states.person.replace('{{name}}', person.name), {
      exact: false,
    }),
  ).toBeTruthy();
  const takenOuts = screen.getAllByText(
    copy.states.out.replace('{{name}}', person.name),
    { exact: false },
  );
  expect(takenOuts).toHaveLength(2);
  expect(takenOuts[0].textContent).toMatch(/ · \S/u);
  const out = screen.getByRole('link', { name: /Login page spins/u });
  expect(out.className).toContain('text-muted-foreground');
  expect(out.className).toContain('line-through');
  expect(out.className).not.toContain('font-medium');
  expect(
    screen
      .getByRole('link', { name: /Export keeps turning/u })
      .compareDocumentPosition(out) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(tabs.queryAllByRole('link')).toHaveLength(3);
  // Nothing on the page is selected for anything, so its pager counts no selection.
  expect(screen.queryByText(/row\(s\) selected/u)).toBeNull();

  // A group with many tickets names the first five that stand in it and folds the rest, so one fault does not push
  // the other groups off the page; the ticket taken out is shown all the while, after the fold. Unfolding lists
  // every ticket in place, and folds again.
  const user = userEvent.setup();
  expect(screen.getByRole('link', { name: /Runs twice 15/u })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /Runs twice 16/u })).toBeNull();
  expect(
    screen.getByRole('link', { name: /Ran once after all/u }),
  ).toBeTruthy();
  const unfold = screen.getByRole('button', {
    name: enUS.ticketAgent.groupUnfold_other.replace('{{count}}', '2'),
  });
  expect(unfold.getAttribute('aria-expanded')).toBe('false');
  await user.click(unfold);
  expect(screen.getByRole('link', { name: /Runs twice 17/u })).toBeTruthy();
  await user.click(
    screen.getByRole('button', { name: enUS.ticketAgent.groupFold }),
  );
  expect(screen.queryByRole('link', { name: /Runs twice 17/u })).toBeNull();

  // Only the groups a person took a ticket out of, which is where the look was wrong.
  await user.click(screen.getByRole('switch', { name: copy.onlyTakenOut }));
  await waitFor(() =>
    expect(asked(api, 'supportAgentGroups', { takenOut: 'true' })).toBe(true),
  );
  expect(await screen.findByText('Export times out')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Headers garbled')).toBeNull());

  // What it doubted, each with the other ticket, why, and the answer or that there is none yet.
  await user.click(
    tabs.getByRole('link', { name: new RegExp(`^${copy.tabs.doubted}`, 'u') }),
  );
  expect(await screen.findByText('Another file format.')).toBeTruthy();
  expect(
    screen.getByRole('link', { name: /Excel headers garbled/u }),
  ).toBeTruthy();
  expect(screen.getByText(copy.answers.accepted)).toBeTruthy();
  expect(screen.getByText(copy.answers.pending)).toBeTruthy();
  expect(asked(api, 'supportAgentAnswers', { action: 'maybeSame' })).toBe(true);

  // Its runs alone, with what a look did besides grouping.
  await user.click(tabs.getByRole('link', { name: copy.tabs.runs }));
  expect(await screen.findByText(runs.leftGroup)).toBeTruthy();
  expect(
    screen.getByText(runs.doubted_one.replace('{{count}}', '1')),
  ).toBeTruthy();
  expect(asked(api, 'supportAgentRuns', { capability: 'grouping' })).toBe(true);
});

it('takes triage apart in one list: how much of what it set stayed, and its runs, each with what a person changed of it, narrowed to those by a switch kept in the address', async () => {
  const api = resultsApi();
  render(api, '/agent-settings/results/triage');
  const user = userEvent.setup();
  expect(
    await screen.findByRole('heading', {
      name: copy.capabilities.triage.title,
    }),
  ).toBeTruthy();
  expect(
    await screen.findByText('75% kept · 4 set, 3 kept, 1 changed by a person'),
  ).toBeTruthy();
  // No button to read again: the page reads again when it is come back to. (Its way back beside the title needs
  // the application's routes to know where back is, which this harness does not mount.)
  expect(
    screen.queryByRole('button', { name: enUS.agentRuns.refresh }),
  ).toBeNull();
  // One list, with no tabs to choose between: every run of triage, changed or not.
  expect(screen.queryByRole('link', { name: copy.tabs.runs })).toBeNull();
  expect(await screen.findByText('Invoice total is wrong')).toBeTruthy();
  expect(screen.getByText('Cannot export')).toBeTruthy();
  expect(asked(api, 'supportAgentRuns', { capability: 'triage' })).toBe(true);
  expect(asked(api, 'supportAgentRuns', { changed: 'true' })).toBe(false);
  // Every run here is triage's, so the column that names a run's capability elsewhere says what differs between
  // them: the version of the skill each worked by.
  expect(
    screen.getByRole('columnheader', {
      name: enUS.agentRuns.skillVersionColumn,
    }),
  ).toBeTruthy();
  expect(
    screen.queryByRole('columnheader', { name: enUS.agentRuns.capability }),
  ).toBeNull();
  expect(screen.getAllByText('v9').length).toBe(2);
  expect(screen.queryByText(enUS.agentRuns.capabilities.triage)).toBeNull();
  // What a person took back is said on the run that set it: the tag and the priority, who changed each and when,
  // and the way to how the run went. What was set as it stayed says nothing there.
  expect(screen.getByRole('columnheader', { name: copy.changed })).toBeTruthy();
  const changed = document.querySelector('[data-run-changed="run-4"]');
  if (!(changed instanceof HTMLElement)) throw new Error('run-4');
  expect(within(changed).getByText('Billing')).toBeTruthy();
  expect(
    within(changed).getAllByText(new RegExp(person.name, 'u')).length,
  ).toBe(2);
  expect(
    within(changed)
      .getByRole('link', { name: copy.process })
      .getAttribute('href'),
  ).toContain('/tickets/everything/t-4/agent-runs/run-4');
  expect(document.querySelector('[data-run-changed="run-5"]')).toBeNull();
  // The list no longer reads what people changed by itself.
  expect(asked(api, 'supportAgentAnswers')).toBe(false);

  // Narrowed to the runs something was taken back of: where triage was wrong.
  await user.click(screen.getByRole('switch', { name: copy.onlyChanged }));
  await waitFor(() =>
    expect(
      asked(api, 'supportAgentRuns', { capability: 'triage', changed: 'true' }),
    ).toBe(true),
  );
  await waitFor(() => expect(screen.queryByText('Cannot export')).toBeNull());
  expect(screen.getByText('Invoice total is wrong')).toBeTruthy();
  cleanup();

  // The address keeps it, so it is what a link or Back returns to.
  const direct = resultsApi();
  render(direct, '/agent-settings/results/triage?changed=1');
  await waitFor(() =>
    expect(
      asked(direct, 'supportAgentRuns', {
        capability: 'triage',
        changed: 'true',
      }),
    ).toBe(true),
  );
  expect(
    (
      await screen.findByRole('switch', { name: copy.onlyChanged })
    ).getAttribute('aria-checked'),
  ).toBe('true');
});

it('says there is no such page for a capability it does not take apart', async () => {
  render(resultsApi(), '/agent-settings/results/nothing');
  expect(await screen.findByText(copy.unknown)).toBeTruthy();
});
