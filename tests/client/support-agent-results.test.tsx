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
  {
    ...figures('customerReply', {
      accepted: 2,
      edited: 1,
      rejected: 1,
      sent: 6,
    }),
    direct: { flagged: 1, poorReview: 2, handedOver: 1 },
  },
];
const person = { id: 'u-1', name: 'Wang Siqi' };
const run = {
  id: 'run-9',
  capability: 'grouping',
  status: 'succeeded',
  ticket: { id: 't-9', number: 9, title: 'CSV headers garbled' },
  authorizedBy: person,
  trigger: 'ticketCreated',
  skillVersion: 'v9',
  failureCode: null,
  result: { groups: [], proposed: 0, doubted: 1, left: true },
  changed: [],
  doubts: [],
  createdAt: '2026-11-23T08:00:00.000Z',
};

/**
 * Three looks for the same problem: one that grouped its ticket and had another taken out of the group by a person,
 * one that was not sure of two tickets, one answered and one not, and one that found nothing.
 */
const looks = [
  {
    ...run,
    id: 'run-1',
    ticket: { id: 't-3', number: 3, title: 'Report spins' },
    result: {
      groups: [{ theme: 'Export times out', tickets: 3 }],
      proposed: 2,
      found: [
        { id: 't-4', number: 4, title: 'Export fails' },
        { id: 't-2', number: 2, title: 'Print layout off' },
      ],
    },
    changed: [
      {
        id: 's-9',
        tag: null,
        priority: null,
        ticket: { id: 't-2', number: 2, title: 'Print layout off' },
        reason: '',
        decidedBy: person,
        decidedAt: '2026-11-22T09:00:00.000Z',
      },
    ],
  },
  {
    ...run,
    id: 'run-9',
    doubts: [
      {
        id: 's-1',
        other: { id: 't-7', number: 7, title: 'Excel headers garbled' },
        status: 'accepted',
        reason: 'Another file format.',
        decidedBy: person,
        decidedAt: '2026-11-23T09:00:00.000Z',
      },
      {
        id: 's-2',
        other: { id: 't-8', number: 8, title: 'Import preview blank' },
        status: 'pending',
        reason: 'Comes and goes.',
        decidedBy: null,
        decidedAt: null,
      },
    ],
  },
  {
    ...run,
    id: 'run-10',
    ticket: { id: 't-10', number: 10, title: 'Cannot print labels' },
    result: { groups: [], proposed: 0 },
  },
];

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
        ticket: null,
        reason: 'Mentions an invoice.',
        decidedBy: person,
        decidedAt: '2026-11-22T10:00:00.000Z',
      },
      {
        id: 's-5',
        tag: null,
        priority: 'urgent',
        ticket: null,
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
/**
 * Replies the automatic reply drafted or sent: one a person rejected, one sent as written, one it sent that a person
 * marked wrong, one it sent that a handover followed, and one still waiting.
 */
const replyRuns = [
  ['run-21', 'Rejected draft', { status: 'rejected', sent: false }],
  ['run-22', 'Used draft', { status: 'accepted', sent: false }],
  [
    'run-23',
    'Flagged reply',
    { status: 'rejected', sent: true, cause: 'flagged' },
  ],
  [
    'run-24',
    'Handed over reply',
    { status: 'rejected', sent: true, by: null, cause: 'handedOver' },
  ],
  [
    'run-26',
    'Poorly reviewed reply',
    { status: 'rejected', sent: true, by: null, cause: 'poorReview' },
  ],
  ['run-25', 'Waiting draft', { status: 'pending', sent: false, by: null }],
].map(([id, text, outcome]) => {
  const {
    status,
    sent,
    by = person,
    cause = null,
  } = outcome as {
    status: string;
    sent: boolean;
    by?: typeof person | null;
    cause?: string | null;
  };
  return {
    ...run,
    id: id as string,
    capability: 'reply',
    result: {
      text: text as string,
      mode: sent ? 'auto' : 'suggest',
      ...(sent ? { sent } : {}),
    },
    reply: {
      status,
      decidedBy: by,
      decidedAt: by ? '2026-11-24T09:00:00.000Z' : null,
      cause,
    },
  };
});

function resultsApi() {
  return vi.fn((call: ApiCall) => {
    const path = call.path;
    const query = (call.query ?? {}) as Record<string, string>;
    if (path === 'supportAgentStats') return { data: stats };
    if (path === 'supportAgentRuns') {
      const listed: readonly (typeof run)[] =
        query.capability === 'triage'
          ? triageRuns
          : String(query.capability).includes('reply')
            ? (replyRuns as unknown as (typeof run)[])
            : looks;
      // Only the runs of one status, or with what came of them that was asked for.
      const shown = listed.filter(
        (one) =>
          (query.changed !== 'true' || one.changed.length) &&
          (query.changed !== 'false' || !one.changed.length) &&
          (query.grouped !== 'true' || one.result.groups.length) &&
          (query.doubted !== 'true' || one.doubts.length) &&
          (query.nothing !== 'true' ||
            (!one.result.groups.length && !one.doubts.length)) &&
          (!query.status || one.status === query.status) &&
          (!query.mode ||
            (one.result as { mode?: string }).mode === query.mode),
      );
      return { data: shown, meta: { total: shown.length } };
    }
    if (path === 'supportReplyReviews')
      return {
        data: [
          {
            id: 'v-1',
            ticket: { id: 't-5', number: 5, title: 'Refund' },
            author: { type: 'agent', name: null },
            excerpt: 'It will arrive tomorrow for sure.',
            score: 2,
            issues: [{ kind: 'promise', note: 'Nothing backs it.' }],
            createdAt: '2026-11-23T08:00:00.000Z',
          },
        ],
        meta: { total: 1, average: { person: 4.2, agent: 2 } },
      };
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

it('takes the look for the same problem apart in one list: its figure, and its runs, each with the group it found, the ticket a person took out and what it doubted with the answers', async () => {
  const api = resultsApi();
  render(api, '/agent-settings/results/similar');
  expect(
    await screen.findByRole('heading', {
      name: copy.pageTitle.replace('{{name}}', enUS.agentSettings.grouping),
    }),
  ).toBeTruthy();
  // The figure this page is about, as a card: its rate large over the counts it is made of.
  await screen.findByText('4 grouped, 3 kept, 1 marked not the same problem');
  expect(
    [...document.querySelectorAll('[data-acceptance-card]')].map((card) =>
      [...card.querySelectorAll('dt, dd span:not(:has(span))')].map(
        (one) => one.textContent,
      ),
    ),
  ).toEqual([
    [
      enUS.agentSettings.actions.linkTask,
      '75%',
      enUS.agentSettings.facts.labels.acceptance,
      '4 grouped, 3 kept, 1 marked not the same problem',
    ],
    // What it was not sure of is counted apart, in a card of its own: of the four a person answered, three were
    // the same problem after all.
    [
      enUS.agentSettings.doubtsTitle,
      '75%',
      enUS.agentSettings.doubtsRate,
      '6 in all, 3 the same problem, 1 not, 2 to confirm',
    ],
  ]);

  // One list with no tabs, the look's runs, named: what was a tab of groups and a tab of doubts is said on the run
  // that found them. Nothing else is read.
  expect(screen.getByRole('heading', { name: copy.runs })).toBeTruthy();
  expect(screen.queryByRole('navigation', { name: /./u })).toBeNull();
  expect(await screen.findByText('Report spins')).toBeTruthy();
  // Its runs are the look's and the group descriptions it has written again.
  expect(
    asked(api, 'supportAgentRuns', { capability: 'grouping,groupBrief' }),
  ).toBe(true);
  expect(
    api.mock.calls.every(([call]) =>
      ['supportAgentStats', 'supportAgentRuns'].includes(call.path),
    ),
  ).toBe(true);
  const outcome = (id: string) => {
    const cell = document.querySelector(`[data-run-outcome="${id}"]`);
    if (!(cell instanceof HTMLElement)) throw new Error(id);
    return cell;
  };
  // The group a look put its ticket in, by its problem, how many tickets report it and which, the ticket it ran on
  // among them in order; and a line to each ticket a person took out of that group, with who did and when.
  const grouped = outcome('run-1');
  expect(grouped.dataset.runChanged).toBe('run-1');
  expect(grouped.firstElementChild!.textContent).toBe(
    'Export times out (3 tickets: #2, #3, #4)',
  );
  expect(
    [...grouped.querySelectorAll('[data-taken-back]')].map(
      (one) => one.textContent,
    ),
  ).toEqual([
    expect.stringMatching(new RegExp(`^${person.name} took out #2 · `, 'u')),
  ]);
  // What a look was not sure of, marked as the ticket's card marks it, the tickets by their numbers on its line,
  // then a line to each a person answered; one nobody answered has none.
  const doubting = outcome('run-9');
  // (This look also took its ticket out of a group it no longer found, which it says first.)
  expect([...doubting.children].map((one) => one.textContent)).toContain(
    `${enUS.ticketAgent.maybeSame}#7, #8`,
  );
  expect(
    [...doubting.querySelectorAll('[data-run-doubt]')].map(
      (one) => one.textContent,
    ),
  ).toEqual([
    expect.stringMatching(
      new RegExp(`^${person.name} confirmed #7 the same problem · `, 'u'),
    ),
  ]);
  expect(doubting.dataset.runChanged).toBeUndefined();
  // A look that found nothing says so.
  expect(outcome('run-10').textContent).toBe(runs.noGroups);
  cleanup();

  // Narrowed by what came of a look, each kept in the address and a chip over the list: the looks that grouped,
  // those that doubted, and those a person corrected.
  for (const [search, param, kept, chip] of [
    ['group=grouped', 'grouped', 'Report spins', copy.groupings.grouped],
    ['group=doubted', 'doubted', 'CSV headers garbled', copy.groupings.doubted],
    ['result=changed', 'changed', 'Report spins', copy.results.changed],
    ['group=nothing', 'nothing', 'Cannot print labels', copy.groupings.nothing],
  ] as const) {
    const narrowed = resultsApi();
    render(narrowed, `/agent-settings/results/similar?${search}`);
    await waitFor(() =>
      expect(
        asked(narrowed, 'supportAgentRuns', {
          capability: 'grouping,groupBrief',
          [param]: 'true',
        }),
      ).toBe(true),
    );
    expect(await screen.findByText(kept)).toBeTruthy();
    // The look that found nothing is listed by its own filter alone.
    expect(Boolean(screen.queryByText('Cannot print labels'))).toBe(
      param === 'nothing',
    );
    // The chip, beside the same words where a run's own doubt is named by them.
    expect(screen.getAllByText(chip).length).toBeGreaterThan(0);
    cleanup();
  }
  // What a look found is the look's own filter: on triage's page the address's `group` narrows nothing.
  const other = resultsApi();
  render(other, '/agent-settings/results/triage?group=grouped');
  expect(await screen.findByText('Cannot export')).toBeTruthy();
  expect(asked(other, 'supportAgentRuns', { grouped: 'true' })).toBe(false);
});

it('narrows a page whose runs follow more than one skill to one of them, and offers no such filter where they follow one', async () => {
  const api = resultsApi();
  render(api, '/agent-settings/results/similar?skill=group-brief');
  // The group descriptions alone, which follow that skill; the chip names it as the library does.
  await waitFor(() =>
    expect(asked(api, 'supportAgentRuns', { capability: 'groupBrief' })).toBe(
      true,
    ),
  );
  expect(screen.getAllByText('group-brief').length).toBeGreaterThan(0);
  // Triage's runs follow one skill: the address's `skill` narrows nothing.
  const other = resultsApi();
  render(other, '/agent-settings/results/triage?skill=group-brief');
  await waitFor(() =>
    expect(asked(other, 'supportAgentRuns', { capability: 'triage' })).toBe(
      true,
    ),
  );
});

it('takes triage apart in one list: how much of what it set stayed, and its runs, each with what a person changed of it, narrowed to those by a switch kept in the address', async () => {
  const api = resultsApi();
  render(api, '/agent-settings/results/triage');
  const user = userEvent.setup();
  expect(
    await screen.findByRole('heading', {
      name: copy.pageTitle.replace('{{name}}', enUS.agentSettings.triage),
    }),
  ).toBeTruthy();
  // Its figures are cards side by side: the two counted together, then what it kept of the tags it added, and of
  // the priorities it set, the last with nothing set yet, which it says rather than 0%.
  await screen.findAllByText('4 set, 3 kept, 1 changed by a person');
  expect(
    [...document.querySelectorAll('[data-acceptance-card]')].map((card) =>
      [...card.querySelectorAll('dt, dd span:not(:has(span))')].map(
        (one) => one.textContent,
      ),
    ),
  ).toEqual([
    // Before the two, the two counted together: the rate the capability's card in Agent settings says.
    [
      enUS.agentSettings.overall,
      '75%',
      enUS.agentSettings.facts.labels.acceptance,
      '4 set, 3 kept, 1 changed by a person',
    ],
    [
      enUS.agentSettings.actions.addTag,
      '75%',
      enUS.agentSettings.facts.labels.acceptance,
      '4 set, 3 kept, 1 changed by a person',
    ],
    [enUS.agentSettings.actions.setPriority, enUS.agentSettings.noDecisions],
  ]);
  // A rate is coloured by how much held, so a card is read before its number is: three of four is a good part,
  // not most.
  expect(
    [...document.querySelectorAll('[data-rate-tone]')].map(
      (rate) => (rate as HTMLElement).dataset.rateTone,
    ),
  ).toEqual(['fair', 'fair']);
  // No button to read again: the page reads again when it is come back to. (Its way back beside the title needs
  // the application's routes to know where back is, which this harness does not mount.)
  expect(
    screen.queryByRole('button', { name: enUS.agentRuns.refresh }),
  ).toBeNull();
  // One list, with no tabs to choose between: every run of triage, changed or not.
  expect(screen.queryByRole('navigation', { name: /./u })).toBeNull();
  expect(await screen.findByText('Invoice total is wrong')).toBeTruthy();
  expect(screen.getByText('Cannot export')).toBeTruthy();
  expect(asked(api, 'supportAgentRuns', { capability: 'triage' })).toBe(true);
  expect(asked(api, 'supportAgentRuns', { changed: 'true' })).toBe(false);
  // Narrowed by nothing until asked: every status. What narrows it is the lists' Filters menu, at the end of the
  // line the list is named on, with no filter applied on it yet.
  expect(
    api.mock.calls.some(
      ([call]) =>
        call.path === 'supportAgentRuns' &&
        'status' in ((call.query ?? {}) as Record<string, unknown>),
    ),
  ).toBe(false);
  expect(
    screen.getByRole('button', { name: enUS.listToolbar.filters }),
  ).toBeTruthy();
  expect(screen.queryByRole('switch')).toBeNull();
  // The skill each worked by, named as the library names it, over its version, as on every capability's page.
  expect(
    screen.getByRole('columnheader', {
      name: enUS.agentRuns.skillVersionColumn,
    }),
  ).toBeTruthy();
  expect(screen.getAllByText('ticket-triage').length).toBe(2);
  expect(screen.getAllByText('v9').length).toBe(2);
  expect(screen.queryByText(enUS.agentRuns.capabilities.triage)).toBeNull();
  // The list is named where another page has its tabs.
  expect(screen.getByRole('heading', { name: copy.runs })).toBeTruthy();
  // What came of a run is what it set, the priority on a line over the tags, without the sentence of why: that
  // is in the run's process. A ticket's title keeps to two lines, with no tooltip repeating it.
  expect(screen.queryByText('Mentions an invoice.')).toBeNull();
  expect(screen.getByText('Invoice total is wrong').closest('a')!.title).toBe(
    '',
  );
  // What a person took back is said where the run set it, with no column of its own: the priority and the tag
  // struck through in their places, and under them one line of who changed them and when, the latest, with no link.
  const changed = document.querySelector('[data-run-changed="run-4"]');
  if (!(changed instanceof HTMLElement)) throw new Error('run-4');
  expect(changed.dataset.runOutcome).toBe('run-4');
  expect(
    [...changed.querySelectorAll('[data-taken-back]')].map(
      (one) => one.textContent,
    ),
  ).toEqual([enUS.services.priority.urgent, 'Billing']);
  expect(
    within(changed).getAllByText(
      new RegExp(`^Changed by ${person.name} · `, 'u'),
    ).length,
  ).toBe(1);
  expect(within(changed).queryByRole('link')).toBeNull();
  // A run nothing was taken back of strikes nothing through.
  expect(document.querySelector('[data-run-changed="run-5"]')).toBeNull();
  expect(
    document
      .querySelector('[data-run-outcome="run-5"]')!
      .querySelector('[data-taken-back]'),
  ).toBeNull();
  // When a run started opens how it went, in a drawer over this page: the ticket's own process drawer.
  expect(
    document
      .querySelector('[data-run-started="run-4"] a')!
      .getAttribute('href'),
  ).toBe('/agent-settings/results/triage/tickets/t-4/runs/run-4');
  // The list no longer reads what people changed by itself.
  expect(asked(api, 'supportAgentAnswers')).toBe(false);

  cleanup();

  // Narrowed to the runs something was taken back of, where triage was wrong: the address keeps it, so it is what
  // a link or Back returns to, and the filter in force is a chip over the list.
  const narrowed = resultsApi();
  render(narrowed, '/agent-settings/results/triage?result=changed');
  await waitFor(() =>
    expect(
      asked(narrowed, 'supportAgentRuns', {
        capability: 'triage',
        changed: 'true',
      }),
    ).toBe(true),
  );
  expect(await screen.findByText('Invoice total is wrong')).toBeTruthy();
  expect(screen.queryByText('Cannot export')).toBeNull();
  expect(screen.getByText(copy.results.changed)).toBeTruthy();
  // Taking the chip off reads every run again.
  await user.click(
    screen.getByRole('button', {
      name: enUS.listToolbar.removeFilter.replace('{{name}}', copy.changes),
    }),
  );
  expect(await screen.findByText('Cannot export')).toBeTruthy();
  expect(screen.queryByText(copy.results.changed)).toBeNull();
  cleanup();

  // The other value keeps the runs nothing was changed of.
  const untouched = resultsApi();
  render(untouched, '/agent-settings/results/triage?result=unchanged');
  await waitFor(() =>
    expect(
      asked(untouched, 'supportAgentRuns', {
        capability: 'triage',
        changed: 'false',
      }),
    ).toBe(true),
  );
  expect(await screen.findByText('Cannot export')).toBeTruthy();
  expect(screen.queryByText('Invoice total is wrong')).toBeNull();
  expect(screen.getByText(copy.results.unchanged)).toBeTruthy();
  cleanup();

  // With it the status the runs are narrowed to, here one no run has, which the list says rather than that
  // triage has not run. Both are chips.
  const direct = resultsApi();
  render(direct, '/agent-settings/results/triage?result=changed&status=failed');
  await waitFor(() =>
    expect(
      asked(direct, 'supportAgentRuns', {
        capability: 'triage',
        changed: 'true',
        status: 'failed',
      }),
    ).toBe(true),
  );
  expect(await screen.findByText(copy.empty.filtered)).toBeTruthy();
  for (const name of [enUS.agentRuns.status, copy.changes])
    expect(
      screen.getByRole('button', {
        name: enUS.listToolbar.removeFilter.replace('{{name}}', name),
      }),
    ).toBeTruthy();
});

it('lists what the review after sending found above the automatic reply’s runs, on the page its card opens', async () => {
  const api = resultsApi();
  render(api, '/agent-settings/results/customerAgent');
  expect(await screen.findByText('Nothing backs it.')).toBeTruthy();
  const headings = screen
    .getAllByRole('heading', { level: 2 })
    .map((one) => one.textContent);
  expect(headings).toEqual([copy.reviews, copy.runs]);
  expect(asked(api, 'supportReplyReviews', { author: 'agent' })).toBe(true);
});

it('says under each reply the automatic reply drafted or sent what a person made of it, who and when', async () => {
  render(resultsApi(), '/agent-settings/results/customerAgent');
  await screen.findByText(/Rejected draft/u);
  const said = (text: string) =>
    screen
      .getByText(new RegExp(text, 'u'))
      .parentElement!.querySelector('[data-run-reply]')?.textContent ?? null;
  const at = (words: string) =>
    words.replace('{{name}}', person.name).replace(/ · \{\{time\}\}$/u, '');
  expect(said('Rejected draft')).toContain(at(runs.replyOutcome.rejected));
  expect(said('Used draft')).toContain(at(runs.replyOutcome.accepted));
  expect(said('Flagged reply')).toContain(at(runs.replyOutcome.flagged));
  expect(said('Handed over reply')).toContain(at(runs.replyOutcome.handedOver));
  expect(said('Poorly reviewed reply')).toContain(
    at(runs.replyOutcome.poorReview),
  );
  expect(said('Waiting draft')).toBeNull();
  // Whether each was a trial or sent directly, in a column of its own, named as the automatic reply's levels are.
  expect(screen.getByRole('columnheader', { name: runs.mode })).toBeTruthy();
  const mode = (text: string) =>
    screen
      .getByText(new RegExp(text, 'u'))
      .closest('tr')!
      .querySelector('[data-run-mode]')!.textContent;
  expect(mode('Rejected draft')).toBe(
    enUS.agentSettings.customerLevels.suggest,
  );
  expect(mode('Flagged reply')).toBe(enUS.agentSettings.customerLevels.auto);
});

it('narrows the automatic reply’s runs to a trial or those sent directly, kept in the address', async () => {
  const api = resultsApi();
  render(api, '/agent-settings/results/customerAgent?mode=auto');
  await screen.findByText(/Flagged reply/u);
  expect(screen.queryByText(/Rejected draft/u)).toBeNull();
  expect(asked(api, 'supportAgentRuns', { mode: 'auto' })).toBe(true);
  expect(
    screen.getByRole('button', {
      name: enUS.listToolbar.removeFilter.replace('{{name}}', runs.mode),
    }),
  ).toBeTruthy();
});

it('reads the automatic reply’s trial apart from its replies sent directly, each card leading to its runs', async () => {
  render(resultsApi(), '/agent-settings/results/customerAgent');
  const card = (name: string) =>
    document.querySelector<HTMLElement>(`[data-acceptance-card="${name}"]`);
  await waitFor(() => expect(card('direct')).not.toBeNull());
  // The drafts: used as written over those a person decided, the replies sent directly left out.
  const trial = card('customerReply')!;
  expect(trial.textContent).toContain(
    enUS.agentSettings.customerLevels.suggest,
  );
  expect(trial.textContent).toContain('50%');
  expect(within(trial).getByRole('link').getAttribute('href')).toContain(
    'mode=suggest',
  );
  // Those sent directly: how many nobody found wrong, of all it sent, and by what the others were turned.
  const direct = card('direct')!;
  expect(direct.textContent).toContain(enUS.agentSettings.customerLevels.auto);
  expect(direct.textContent).toContain('60%');
  const counts = within(direct).getByRole('link');
  expect(counts.textContent).toBe(
    enUS.agentSettings.directCounts
      .replace('{{total}}', '10')
      .replace('{{flagged}}', '1')
      .replace('{{poorReview}}', '2')
      .replace('{{handedOver}}', '1'),
  );
  expect(counts.getAttribute('href')).toContain('mode=auto');
});

it('says there is no such page for a capability it does not take apart', async () => {
  render(resultsApi(), '/agent-settings/results/nothing');
  expect(await screen.findByText(copy.unknown)).toBeTruthy();
});
