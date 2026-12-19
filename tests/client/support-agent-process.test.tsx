import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import zhCN from '../../client/locales/zh-CN.js';
import AgentProcessDrawer from '../../client/pages/support/tickets/detail/agent-process.js';
import { AgentSource } from '../../client/pages/support/tickets/detail/agent-source.js';
import { ASSISTANT_TOOLS } from '../../client/pages/support/tickets/detail/assistant-tools.js';
import type { Triage } from '../../client/pages/support/tickets/detail/agent-triage-data.js';
import {
  TriageActivity,
  TriageRecord,
} from '../../client/pages/support/tickets/detail/agent-triage.js';
import { fieldChangeParts } from '../../client/pages/support/tickets/detail/field-change.js';
import type { TicketFormat } from '../../client/pages/support/tickets/format.js';
import type {
  Entry,
  EntryRefs,
} from '../../client/pages/support/tickets/types.js';
import { apiError, renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.agentProcess;
/** The drawer names what ran in its title. */
const titleOf = (skill: keyof typeof copy.skills) =>
  copy.titleOf.replace('{{skill}}', copy.skills[skill]);
const source = enUS.agentSource;

const queuedRun = {
  id: 'run-1',
  status: 'succeeded',
  trigger: 'ticketCreated',
  triggerInferred: false,
  authorizedBy: { id: 'u-1', name: 'Lee' },
  at: '2026-11-16T08:00:00.000Z',
  instruction: {
    skill: 'reply-draft',
    skillVersion: 'v3',
    settingVersion: 2,
    backgroundIncluded: true,
    readFrom: 'e-1',
    readUpTo: 'e-3',
    entryCount: 3,
  },
  steps: [
    {
      seq: 1,
      tool: 'read_ticket',
      status: 'completed',
      refs: [{ type: 'ticket', id: 't-1', title: 'Upload fails' }],
      hidden: 0,
    },
    {
      seq: 2,
      tool: 'read_timeline',
      status: 'completed',
      refs: [
        {
          type: 'entry',
          id: 'e-1',
          content: '### Findings\nIt fails at 10 MB',
          readCharacters: 17,
          contentTruncated: true,
        },
        // A status change: nothing to read, so counted rather than listed.
        { type: 'entry', id: 'e-2', content: '' },
      ],
      hidden: 0,
    },
    {
      seq: 3,
      tool: 'search_knowledge',
      status: 'completed',
      input: { q: 'upload limit' },
      refs: [
        {
          type: 'doc',
          id: 'd-1',
          title: 'Upload limits',
          excerpt: 'The default limit is 10 MB.',
        },
      ],
      hidden: 2,
      // One more it read has been deleted since.
      gone: 1,
    },
    {
      seq: 4,
      tool: 'search_knowledge',
      status: 'failed',
      failureCode: 'KNOWLEDGE_UNAVAILABLE',
      input: { q: 'proxy' },
      refs: [],
      hidden: 0,
    },
  ],
  conclusion: {
    text: 'Raise the limit in **Settings**.',
    answerable: true,
    mode: 'suggest',
    citations: [{ docId: 'doc-1', title: 'Upload size guide', scope: 'help' }],
    handoff: { reason: 'complex', note: 'Needs the server logs.' },
  },
  legacy: false,
  shared: false,
};

function drawerApi(answer: (call: ApiCall) => unknown) {
  return vi.fn((call: ApiCall) => answer(call));
}

/** The drawer over a ticket, as `client/routes.ts` declares it, with a link to it from the ticket. */
function renderTicket(
  api: ReturnType<typeof drawerApi>,
  route: string,
  link?: Parameters<typeof AgentSource>[0],
  locale?: 'en-US' | 'zh-CN',
) {
  return renderSupport(
    <Routes>
      <Route
        path='/tickets/:ticketId'
        element={
          <div>
            {link ? <AgentSource {...link} /> : null}
            <Outlet />
          </div>
        }
      >
        <Route path='agent-runs/:runId' element={<AgentProcessDrawer />} />
        <Route
          path='agent-executions/:executionId'
          element={<AgentProcessDrawer />}
        />
      </Route>
    </Routes>,
    { api, grants: {}, route, locale },
  );
}

it('opens how an output came about from its source, in one click, with every step, reference and the conclusion', async () => {
  const api = drawerApi((call) =>
    call.path === 'tickets/t-1/agentRuns/run-1'
      ? { data: queuedRun }
      : { data: {} },
  );
  renderTicket(api, '/tickets/t-1', {
    source: { trigger: 'ticketCreated' },
    target: { runId: 'run-1' },
  });
  const user = userEvent.setup();
  expect(await screen.findByText(source.ticketCreated)).toBeTruthy();
  await user.click(
    screen.getByRole('link', {
      name: `${source.view}: ${source.ticketCreated}`,
    }),
  );

  const drawer = await screen.findByRole('dialog', {
    name: titleOf('reply-draft'),
  });
  expect(
    (await within(drawer).findAllByText(copy.status.succeeded)).length,
  ).toBe(4);
  expect(within(drawer).getByText(source.ticketCreated)).toBeTruthy();
  // What it was given.
  expect(
    within(drawer).getByText('Skill reply-draft, version v3'),
  ).toBeTruthy();
  expect(within(drawer).getByText(copy.backgroundIncluded)).toBeTruthy();
  expect(within(drawer).getByText('Read 3 timeline entries')).toBeTruthy();
  expect(
    within(drawer).getByText(
      '1 timeline activity without text, such as a status change',
    ),
  ).toBeTruthy();
  expect(within(drawer).queryByText('Untitled')).toBeNull();
  // An entry is named by its first line with words, not by a note's heading.
  expect(within(drawer).getByText('It fails at 10 MB')).toBeTruthy();
  // Every step in order, a failed one with its code, and what the viewer may not see counted only.
  const steps = within(
    within(drawer).getByRole('region', { name: copy.steps }),
  ).getAllByRole('listitem');
  expect(
    steps
      .filter((item) => item.parentElement?.tagName === 'OL')
      .map((item) => item.textContent?.match(/^\d+\./u)?.[0]),
  ).toEqual(['1.', '2.', '3.', '4.']);
  expect(within(drawer).getByText('Searched for “upload limit”')).toBeTruthy();
  expect(within(drawer).getByText('Upload limits')).toBeTruthy();
  // What was read with words of its own opens to them; a ticket named by its title alone has nothing to open, so it
  // is a plain line and not a disclosure that opens nothing.
  expect(
    within(drawer)
      .getByText('Upload limits')
      .closest('[data-slot=collapsible]'),
  ).toBeTruthy();
  expect(
    within(drawer).getByText('Upload fails').closest('[data-slot=collapsible]'),
  ).toBeNull();
  expect(within(drawer).getByText('2 more items you cannot see')).toBeTruthy();
  // What was deleted since is said as that, apart from what the viewer may not see.
  expect(within(drawer).getByText('1 more item deleted since')).toBeTruthy();
  expect(within(drawer).getByText('KNOWLEDGE_UNAVAILABLE')).toBeTruthy();
  expect(within(drawer).getByText(copy.status.failed)).toBeTruthy();
  expect(
    within(drawer).getByText('It read only the first 17 characters.'),
  ).toBeTruthy();
  // The conclusion's words, the articles it rests on as the draft card shows them, and the rest of the result a click
  // away, without what the page already says: whether it could answer and at which level.
  // The drawer can show the steps before the Markdown renderer loads the conclusion.
  expect((await within(drawer).findByText('Settings')).tagName).toBe('STRONG');
  expect(within(drawer).getByText(enUS.ticketAgent.draftSources)).toBeTruthy();
  expect(
    within(drawer)
      .getAllByRole('link', { name: 'Upload size guide' })
      .some((link) => link.getAttribute('href')?.includes('/help/doc-1')),
  ).toBe(true);
  const details = within(drawer)
    .getByText(copy.details)
    .closest('[data-slot=collapsible]')!;
  expect(details.textContent).toContain('Needs the server logs.');
  expect(details.textContent).not.toMatch(/answerable|"mode"|citations/u);
  expect(
    api.mock.calls.filter(([call]) => call.path.includes('agentRuns')),
  ).toHaveLength(1);
});

it.each([
  ['en-US', enUS.agentProcess, '0 results returned'],
  ['zh-CN', zhCN.agentProcess, '返回 0 条结果'],
] as const)(
  'shows specific GitHub search failures and a completed empty search in %s',
  async (locale, labels, zero) => {
    const codes = [
      'GITHUB_RATE_LIMITED',
      'GITHUB_FORBIDDEN',
      'GITHUB_INVALID_QUERY',
      'GITHUB_UNREACHABLE',
    ] as const;
    const api = drawerApi(() => ({
      data: {
        ...queuedRun,
        instruction: { skill: 'ticket-investigation' },
        steps: [
          ...codes.map((failureCode, index) => ({
            seq: index + 1,
            tool: 'search_github_issues',
            status: 'failed',
            failureCode,
            refs: [],
            hidden: 0,
          })),
          {
            seq: 5,
            tool: 'search_github_issues',
            status: 'completed',
            resultCount: 0,
            refs: [],
            hidden: 0,
          },
        ],
      },
    }));
    await renderTicket(api, '/tickets/t-1/agent-runs/run-1', undefined, locale);
    const drawer = within(await screen.findByRole('dialog'));
    for (const code of codes) {
      expect(await drawer.findByText(labels.failures[code])).toBeTruthy();
      expect(drawer.queryByText(code)).toBeNull();
    }
    const empty = drawer.getByText(zero).closest('li')!;
    expect(within(empty).getByText(labels.status.completed)).toBeTruthy();
  },
);

it('names every step of an assistant answer in words, the draft tool included', async () => {
  // Each tool the answer's own list names is named here too: the drawer once showed `support_draft_task` as it is.
  for (const tool of ASSISTANT_TOOLS) {
    const api = drawerApi((call) =>
      call.path === 'tickets/t-1/assistant/executions/x-1'
        ? {
            data: {
              ...queuedRun,
              id: 'x-1',
              status: 'completed',
              trigger: 'person',
              authorizedBy: { id: 'agent-1', name: 'Agent One' },
              instruction: { question: 'Make a task for this.' },
              steps: [
                { seq: 1, tool, status: 'completed', refs: [], hidden: 0 },
              ],
              conclusion: 'Ready to open.',
            },
          }
        : { data: {} },
    );
    renderTicket(api, '/tickets/t-1/agent-executions/x-1');
    const drawer = await screen.findByRole('dialog', {
      name: titleOf('ticket-assistant'),
    });
    expect(
      await within(drawer).findByText(enUS.ticketAgent.tools[tool]),
    ).toBeTruthy();
    expect(within(drawer).queryByText(tool)).toBeNull();
    cleanup();
  }
});

it('shows the asker their question and the answer, and a colleague only the steps and what it wrote here', async () => {
  const own = {
    ...queuedRun,
    id: 'x-1',
    status: 'completed',
    trigger: 'person',
    authorizedBy: { id: 'agent-1', name: 'Agent One' },
    instruction: { question: 'Has this company seen this before?' },
    steps: [
      {
        seq: 1,
        tool: 'support_company_tickets',
        status: 'completed',
        refs: [],
        hidden: 1,
      },
    ],
    conclusion: 'Yes, in **T-12**.',
  };
  const api = drawerApi((call) =>
    call.path === 'tickets/t-1/assistant/executions/x-1'
      ? { data: own }
      : { data: {} },
  );
  renderTicket(api, '/tickets/t-1/agent-executions/x-1');
  const drawer = await screen.findByRole('dialog', {
    name: titleOf('ticket-assistant'),
  });
  expect(
    await within(drawer).findByText('Has this company seen this before?'),
  ).toBeTruthy();
  expect(within(drawer).getByText('Asked by Agent One')).toBeTruthy();
  expect(
    within(drawer).getByText(enUS.ticketAgent.tools.support_company_tickets),
  ).toBeTruthy();
  expect((await within(drawer).findByText('T-12')).tagName).toBe('STRONG');
  cleanup();

  const shared = {
    ...own,
    authorizedBy: { id: 'u-2', name: 'Kim' },
    instruction: null,
    conclusion: { entries: ['e-9'] },
    shared: true,
  };
  renderTicket(
    drawerApi(() => ({ data: shared })),
    '/tickets/t-1/agent-executions/x-1',
  );
  const other = await screen.findByRole('dialog', {
    name: titleOf('ticket-assistant'),
  });
  expect(
    await within(other).findByText(copy.shared.replace('{{name}}', 'Kim')),
  ).toBeTruthy();
  expect(
    within(other).queryByText('Has this company seen this before?'),
  ).toBeNull();
  expect(within(other).queryByText('T-12')).toBeNull();
  expect(
    within(other).getByText('It wrote 1 entry on this ticket.'),
  ).toBeTruthy();
});

it('shows the newest few of a long timeline it read, and the earlier ones on one click', async () => {
  renderTicket(
    drawerApi(() => ({
      data: {
        ...queuedRun,
        steps: [
          {
            seq: 1,
            tool: 'read_timeline',
            status: 'completed',
            refs: [1, 2, 3, 4, 5, 6].map((n) => ({
              type: 'entry',
              id: `e-${n}`,
              content: `Message ${n}`,
            })),
            hidden: 0,
          },
        ],
      },
    })),
    '/tickets/t-1/agent-runs/run-1',
  );
  const drawer = await screen.findByRole('dialog', { name: copy.title });
  expect(await within(drawer).findAllByText('Message 6')).not.toHaveLength(0);
  expect(within(drawer).getAllByText('Message 4')).not.toHaveLength(0);
  expect(within(drawer).queryAllByText('Message 3')).toHaveLength(0);
  await userEvent
    .setup()
    .click(
      within(drawer).getByRole('button', { name: 'Show 3 earlier items' }),
    );
  expect(within(drawer).getAllByText('Message 1')).not.toHaveLength(0);
});

it('folds even one earlier entry, so a step never lists more than three', async () => {
  renderTicket(
    drawerApi(() => ({
      data: {
        ...queuedRun,
        steps: [
          {
            seq: 1,
            tool: 'read_timeline',
            status: 'completed',
            refs: [1, 2, 3, 4].map((n) => ({
              type: 'entry',
              id: `e-${n}`,
              content: `Message ${n}`,
            })),
            hidden: 0,
          },
        ],
      },
    })),
    '/tickets/t-1/agent-runs/run-1',
  );
  const drawer = await screen.findByRole('dialog', { name: copy.title });
  expect(
    await within(drawer).findByRole('button', { name: 'Show 1 earlier item' }),
  ).toBeTruthy();
  expect(within(drawer).queryAllByText('Message 1')).toHaveLength(0);
  expect(
    within(drawer).queryByRole('button', { name: 'Show 3 earlier items' }),
  ).toBeNull();
});

it('says of a look for the same problem that was not sure which tickets it found and that it grouped none', async () => {
  renderTicket(
    drawerApi(() => ({
      data: {
        ...queuedRun,
        conclusion: {
          groups: [],
          unsure: { tickets: [7, 9], reason: 'Both slow; cause unclear.' },
        },
      },
    })),
    '/tickets/t-1/agent-runs/run-1',
  );
  const drawer = await screen.findByRole('dialog', { name: copy.title });
  expect(
    await within(drawer).findByText(
      copy.similarUnsure.replace('{{tickets}}', '#7 #9'),
    ),
  ).toBeTruthy();
  expect(within(drawer).getByText('Both slow; cause unclear.')).toBeTruthy();
  expect(within(drawer).queryByText(copy.similarLeft)).toBeNull();
});

it('sets what a person said since apart from what the look concluded', async () => {
  renderTicket(
    drawerApi(() => ({
      data: {
        ...queuedRun,
        conclusion: {
          // The look grouped nothing: it was not sure of two tickets.
          groups: [],
          unsure: { tickets: [7, 9], reason: 'Both slow; cause unclear.' },
          // A colleague then said one of them reports the same problem.
          confirmed: [
            {
              by: { id: 'u-2', name: 'Lee' },
              at: '2026-11-23T06:39:01.574Z',
              tickets: [{ type: 'ticket', id: 't-7', number: 7 }],
            },
          ],
        },
      },
    })),
    '/tickets/t-1/agent-runs/run-1',
  );
  const drawer = await screen.findByRole('dialog', { name: copy.title });
  // Its own conclusion stands as it was, and names no group.
  expect(
    await within(drawer).findByText(
      copy.similarUnsure.replace('{{tickets}}', '#7 #9'),
    ),
  ).toBeTruthy();
  expect(
    within(drawer).queryByText(copy.group_other.replace('{{count}}', '2')),
  ).toBeNull();
  // The colleague's word is a line of its own.
  expect(
    within(drawer).getByText(
      copy.similarConfirmed
        .replace('{{name}}', 'Lee')
        .replace('{{tickets}}', '#7'),
    ),
  ).toBeTruthy();
});

it('says of a look asked for again that it took the ticket out of the group it no longer found', async () => {
  renderTicket(
    drawerApi(() => ({
      data: {
        ...queuedRun,
        conclusion: {
          groups: [],
          left: true,
          unsure: { tickets: [7], reason: 'Another file format.' },
        },
      },
    })),
    '/tickets/t-1/agent-runs/run-1',
  );
  const drawer = await screen.findByRole('dialog', { name: copy.title });
  expect(await within(drawer).findByText(copy.similarLeft)).toBeTruthy();
  expect(within(drawer).getByText('Another file format.')).toBeTruthy();
});

it('says of a look that grouped nothing that it found no ticket reporting the same problem', async () => {
  renderTicket(
    drawerApi(() => ({ data: { ...queuedRun, conclusion: { groups: [] } } })),
    '/tickets/t-1/agent-runs/run-1',
  );
  const drawer = await screen.findByRole('dialog', { name: copy.title });
  expect(
    await within(drawer).findByText(enUS.ticketAgent.similarEmpty),
  ).toBeTruthy();
});

it('says what it can for a run still going, an old run, a hidden conclusion and one the viewer may not see', async () => {
  const running = {
    ...queuedRun,
    status: 'running',
    steps: [],
    conclusion: null,
  };
  let answer: unknown = { data: running };
  const api = drawerApi(() => answer);
  renderTicket(api, '/tickets/t-1/agent-runs/run-1');
  const user = userEvent.setup();
  const drawer = await screen.findByRole('dialog', { name: copy.title });
  expect(await within(drawer).findByText(copy.runningHint)).toBeTruthy();
  expect(within(drawer).getByText(copy.noStepsYet)).toBeTruthy();
  expect(within(drawer).getByText(copy.noConclusionYet)).toBeTruthy();
  // Not called a success before it is one.
  expect(within(drawer).queryByText(copy.status.succeeded)).toBeNull();
  answer = { data: { ...queuedRun, conclusion: { redacted: true } } };
  await user.click(within(drawer).getByRole('button', { name: copy.refresh }));
  expect(await within(drawer).findByText(copy.redacted)).toBeTruthy();
  cleanup();

  renderTicket(
    drawerApi(() => ({
      data: {
        ...queuedRun,
        trigger: 'person',
        triggerInferred: true,
        instruction: null,
        steps: [],
        legacy: true,
        conclusion: { text: 'Old summary' },
      },
    })),
    '/tickets/t-1/agent-runs/run-1',
  );
  const legacy = await screen.findByRole('dialog', { name: copy.title });
  expect(await within(legacy).findByText(copy.legacy)).toBeTruthy();
  expect(within(legacy).getByText('Asked by Lee (inferred)')).toBeTruthy();
  expect(within(legacy).queryByRole('region', { name: copy.steps })).toBeNull();
  expect(within(legacy).getByText('Old summary')).toBeTruthy();
  cleanup();

  renderTicket(
    drawerApi(() => apiError(404, 'NOT_FOUND')),
    '/tickets/t-1/agent-runs/run-9',
  );
  const missing = await screen.findByRole('dialog', { name: copy.title });
  expect(await within(missing).findByText(copy.notFound)).toBeTruthy();
});

const format = {
  fullDateTime: (iso: string) => iso,
} as unknown as TicketFormat;

const proposed: Triage = {
  runId: 'run-2',
  trigger: 'customerMessage',
  authorizedBy: null,
  at: '2026-11-16T08:00:00.000Z',
  priority: 'high',
  reason: 'It stopped working after the upgrade.',
  suggestions: [
    {
      id: 's-9',
      action: 'setPriority',
      value: 'high',
      tag: null,
      status: 'pending',
      decidedBy: null,
      decidedAt: null,
    },
  ],
};

it('records a triage on the timeline with its process a click away, without a word of what started it, deciding nothing there', async () => {
  renderSupport(<TriageActivity triage={proposed} format={format} />, {
    api: vi.fn(() => ({ data: {} })),
    grants: {},
  });
  // What it proposed and that it still waits; it is decided on the assistant panel.
  expect(await screen.findByText(/Ticket triage/u)).toBeTruthy();
  // A triage starts one way, so the line does not say what started it: that is in its process.
  expect(screen.queryByText(source.customerMessage)).toBeNull();
  // The time it was done is the way into its process: one link, named for what it opens.
  expect(
    screen
      .getByRole('link', { name: new RegExp(`^${source.view}: `, 'u') })
      .getAttribute('href'),
  ).toContain('agent-runs/run-2');
  expect(screen.queryByText(source.view)).toBeNull();
  expect(
    screen.queryByRole('button', {
      name: `${enUS.ticketAgent.accept} ${enUS.ticketAgent.setPriority}`,
    }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', { name: enUS.ticketAgent.acceptAll }),
  ).toBeNull();
});

it('tells what a triage set as one line, tags and priority together, with its process a click away', async () => {
  const entry = (id: string, action: string, changes: unknown) =>
    ({
      id,
      at: '2026-11-18T08:00:00.000Z',
      type: 'activity',
      actorType: 'agent',
      actorId: null,
      action,
      changes,
      viaAgent: true,
      agentRunId: 'run-9',
      agentCapability: 'triage',
      trigger: 'ticketCreated',
      authorizedBy: null,
    }) as unknown as Entry;
  renderSupport(
    <TriageRecord
      entries={[
        entry('e-1', 'tagsChanged', [
          { field: 'tagIds', from: ['tag-0'], to: ['tag-0', 'tag-1', 'tag-2'] },
        ]),
        entry('e-2', 'priorityChanged', [
          { field: 'priority', from: 'normal', to: 'urgent' },
        ]),
      ]}
      refs={
        {
          users: {},
          tags: {
            'tag-0': { name: 'Old', color: 'gray' },
            'tag-1': { name: 'Workflow', color: 'blue' },
            'tag-2': { name: 'Outage', color: 'red' },
          },
        } as unknown as EntryRefs
      }
      format={format}
    />,
    { api: vi.fn(() => ({ data: {} })), grants: {} },
  );
  // Named as Ticket triage; only the tags it added and the priority it moved, each as its badge.
  // The name runs straight into what it did, as one phrase.
  const line = (
    await screen.findByRole('link', {
      name: `${source.view}: Ticket triage`,
    })
  ).closest('p')!;
  expect(line.textContent).toMatch(
    /Ticket triage added the tagsWorkflowOutage, changed the priorityNormal→Urgent/u,
  );
  expect(within(line).queryByText('Old')).toBeNull();
  expect(line.querySelectorAll('svg').length).toBeGreaterThan(0);
  expect(screen.queryByText(source.ticketCreated)).toBeNull();
  // The way into its process is the agent's name in the words, not the time, words after it or a row of its own.
  const links = within(line).getAllByRole('link');
  expect(links).toHaveLength(1);
  expect(links[0]).toHaveTextContent('Ticket triage');
  expect(links[0].getAttribute('href')).toContain('agent-runs/run-9');
  expect(line.querySelector('time')?.closest('a')).toBeNull();
  expect(within(line).queryByText(source.view)).toBeNull();
  // Why is in its process, a click away: the line itself stays one line.
  expect(screen.queryByText(enUS.ticketAgent.triage.reason)).toBeNull();
});

it("draws a person's change of tags or priority with their badges, in the sentence its words make", async () => {
  const entry = (action: string, changes: unknown) =>
    ({
      id: 'e-1',
      at: '2026-11-18T08:00:00.000Z',
      type: 'activity',
      actorType: 'person',
      actorId: 'u-1',
      action,
      changes,
    }) as unknown as Entry;
  const refs = {
    users: {},
    tags: {
      'tag-0': { name: 'Old', color: 'gray' },
      'tag-1': { name: 'Workflow', color: 'blue' },
    },
  } as unknown as EntryRefs;
  const t = (key: string, options?: Record<string, unknown>) =>
    key
      .split('.')
      .reduce<unknown>(
        (group, part) => (group as Record<string, unknown>)[part],
        enUS,
      )!
      .toString()
      .replace(/\{\{(\w+)\}\}/gu, (_, name: string) => String(options?.[name]));
  renderSupport(
    <>
      {/* One tag put on and one taken off: each sentence with its tag as a badge. */}
      <p data-testid='tags'>
        {fieldChangeParts(
          entry('tagsChanged', [
            { field: 'tagIds', from: ['tag-0'], to: ['tag-1'] },
          ]),
          refs,
          'Lee',
          t,
        )}
      </p>
      <p data-testid='priority'>
        {fieldChangeParts(
          entry('priorityChanged', [
            { field: 'priority', from: 'normal', to: 'high' },
          ]),
          refs,
          'Lee',
          t,
        )}
      </p>
    </>,
    { api: vi.fn(() => ({ data: {} })), grants: {} },
  );
  expect((await screen.findByTestId('tags')).textContent).toBe(
    'Lee added tagsWorkflowLee removed tagsOld',
  );
  expect(screen.getByTestId('priority').textContent).toBe(
    'Lee changed the priority:Normal→High',
  );
  // A status as its mark and name, whichever of the two a change names.
  const moved = fieldChangeParts(
    entry('statusChanged', [
      { field: 'status', from: 'open', to: 'paused' },
      { field: 'substatusId', from: 's-1', to: 's-2' },
    ]),
    {
      ...refs,
      substatuses: {
        's-1': { key: 'inProgress', name: null, status: 'open' },
        's-2': { key: 'waitingCustomer', name: null, status: 'paused' },
      },
    } as unknown as EntryRefs,
    'Lee',
    t,
  )!;
  expect(moved.filter(Boolean)).toHaveLength(4);
  // Any other entry stays plain words.
  expect(fieldChangeParts(entry('assigned', []), refs, 'Lee', t)).toBeNull();
});

it('concludes a triage with what it set, tags and priority as badges, its reason apart, and names a ticket it read by number', async () => {
  const triaged = {
    ...queuedRun,
    // What it was comes with the run itself, so one kept from before processes were recorded is titled too.
    capability: 'triage',
    instruction: null,
    steps: [
      {
        seq: 1,
        tool: 'read_ticket',
        status: 'completed',
        refs: [
          { type: 'ticket', id: 't-1', number: 100, title: 'Export fails' },
        ],
        hidden: 0,
      },
    ],
    conclusion: {
      triage: {
        tags: [{ id: 'tag-1', name: 'Workflow', color: 'blue' }],
        priority: { from: 'normal', to: 'urgent' },
      },
      reason: 'It stopped working after the upgrade.',
    },
  };
  renderTicket(
    drawerApi(() => ({ data: triaged })),
    '/tickets/t-1/agent-runs/run-1',
  );
  // Titled with the capability's name, as Agent settings and the runs list name it.
  const dialog = await screen.findByRole('dialog', {
    name: copy.titleOf.replace('{{skill}}', enUS.agentRuns.capabilities.triage),
  });
  expect(await within(dialog).findByText('added the tags')).toBeTruthy();
  const line = within(dialog).getByText('added the tags').closest('p')!;
  expect(line.textContent).toBe(
    'added the tagsWorkflow, changed the priorityNormal→Urgent',
  );
  // Why it did, as a part of its own rather than as the conclusion.
  expect(within(dialog).getByText(enUS.ticketAgent.triage.reason)).toBeTruthy();
  expect(
    within(dialog).getByText('It stopped working after the upgrade.'),
  ).toBeTruthy();
  // No raw ids or values left to open.
  expect(within(dialog).queryByText(enUS.agentProcess.details)).toBeNull();
  // The ticket it read, named by its number alone, as a ticket is everywhere else.
  expect(within(dialog).getByText('#100')).toBeTruthy();
  expect(within(dialog).queryByText(/Ticket #100/u)).toBeNull();
});

it('says of an automatic reply that its searches reach only what customers may read, and of no other run', async () => {
  const replied = {
    ...queuedRun,
    capability: 'reply',
    instruction: null,
    steps: [
      {
        seq: 1,
        tool: 'search_knowledge',
        status: 'completed',
        input: { q: 'support ends' },
        refs: [],
        hidden: 0,
      },
    ],
    conclusion: null,
  };
  renderTicket(
    drawerApi(() => ({ data: replied })),
    '/tickets/t-1/agent-runs/run-1',
  );
  const dialog = await screen.findByRole('dialog', {
    name: copy.titleOf.replace('{{skill}}', enUS.agentRuns.capabilities.reply),
  });
  expect(within(dialog).getByText(copy.customerSearchScope)).toBeTruthy();
});

it('says of an automatic reply run while the help center was closed that it searched only external documents', async () => {
  renderTicket(
    drawerApi(() => ({
      data: {
        ...queuedRun,
        capability: 'reply',
        instruction: {
          settingVersion: 1,
          backgroundIncluded: false,
          helpCenterOpen: false,
        },
        steps: [],
        conclusion: null,
      },
    })),
    '/tickets/t-1/agent-runs/run-1',
  );
  await screen.findByRole('dialog');
  expect(screen.getByText(copy.customerSearchScopeClosed)).toBeTruthy();
  expect(screen.queryByText(copy.customerSearchScope)).toBeNull();
});

it('says nothing of where a triage searched, which may read internal articles', async () => {
  renderTicket(
    drawerApi(() => ({
      data: {
        ...queuedRun,
        capability: 'triage',
        instruction: null,
        steps: [],
        conclusion: null,
      },
    })),
    '/tickets/t-1/agent-runs/run-1',
  );
  await screen.findByRole('dialog');
  expect(screen.queryByText(copy.customerSearchScope)).toBeNull();
});

it('tells in an investigation’s process what it read, what it never looked at and why, and its note as its conclusion', async () => {
  const api = drawerApi((call) =>
    call.path === 'tickets/t-1/agentRuns/run-inv'
      ? {
          data: {
            ...queuedRun,
            id: 'run-inv',
            capability: 'investigation',
            instruction: {
              ...queuedRun.instruction,
              skill: 'ticket-investigation',
            },
            steps: [
              {
                seq: 1,
                tool: 'read_same_problem',
                status: 'completed',
                refs: [
                  {
                    type: 'ticket',
                    id: 't-7',
                    number: 7,
                    title: 'Exports fail',
                  },
                  {
                    type: 'task',
                    id: 'k-10',
                    number: 10,
                    title: 'Fix exports',
                  },
                ],
                hidden: 0,
              },
            ],
            conclusion: {
              summary: 'Exports fail after the upgrade.',
              avoid: [],
              note: '### Summary\nExports fail after the upgrade.',
              citations: [],
              sources: [
                { source: 'ticket', status: 'checked' },
                { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
                {
                  source: 'githubIssues',
                  status: 'skipped',
                  reason: 'searchFailed',
                },
              ],
              noteEntryId: 'e-9',
            },
          },
        }
      : { data: {} },
  );
  renderTicket(api, '/tickets/t-1/agent-runs/run-inv');
  const drawer = await screen.findByRole('dialog');
  // What it never looked at, and why, under its steps; one it tried and failed at is its step's to say.
  expect(
    await within(drawer).findByText(
      enUS.ticketAgent.investigation.reasons.noLinkedTask,
      { exact: false },
    ),
  ).toBeTruthy();
  expect(
    within(drawer).queryByText(
      enUS.ticketAgent.investigation.reasons.searchFailed,
      { exact: false },
    ),
  ).toBeNull();
  // A task is named as the pages name it, apart from a ticket.
  expect(within(drawer).getByText('T-10')).toBeTruthy();
  expect(within(drawer).getByText('#7')).toBeTruthy();
  // Its conclusion is the note it wrote, with none of its data beside it.
  const conclusion = within(drawer).getByRole('region', {
    name: copy.conclusion,
  });
  expect(
    await within(conclusion).findByText('Exports fail after the upgrade.'),
  ).toBeTruthy();
  expect(within(drawer).queryByText(/"noLinkedTask"/u)).toBeNull();
  expect(within(drawer).queryByText(copy.details)).toBeNull();
});
