import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { TicketAssistantPanel } from '../../client/pages/support/tickets/detail/assistant-panel.js';
import {
  type FollowUpTarget,
  TicketAssistantBox,
} from '../../client/pages/support/tickets/detail/ticket-assistant.js';
import {
  type ComposerRequest,
  useComposerRequests,
} from '../../client/pages/support/tickets/detail/composer-requests.js';
import type { TicketDetail } from '../../client/pages/support/tickets/types.js';
import { renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.ticketAgent;

const ticket = (handle = true) =>
  ({
    id: 't-1',
    version: 4,
    tags: [{ id: 'tag-0', name: 'Old', color: 'gray' }],
    can: { handle },
  }) as unknown as TicketDetail;

function apiFor(
  insights: Record<string, unknown>,
  onPatch: () => unknown = () => ({ data: ticket() }),
) {
  return vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/agentInsights'))
      return {
        data: {
          enabled: true,
          summary: { state: 'none', text: null },
          triagePending: false,
          customerReply: null,
          ...insights,
        },
      };
    if (call.path.endsWith('/assistant'))
      return { data: { enabled: true, running: false, messages: [] } };
    if (call.method === 'PATCH') return onPatch();
    return { data: {} };
  });
}

/** The panel as the page holds it: Follow up opens the assistant's box, about the output chosen. */
function Page({ handle }: { readonly handle: boolean }): ReactElement {
  const [followUp, setFollowUp] = useState<FollowUpTarget | null>(null);
  return (
    <>
      <TicketAssistantPanel
        ticket={ticket(handle)}
        revision={0}
        onAssisted={vi.fn()}
        onFollowUp={setFollowUp}
      />
      {followUp ? (
        <TicketAssistantBox
          ticketId='t-1'
          onChanged={vi.fn()}
          onClose={() => setFollowUp(null)}
          followUp={followUp}
          onFollowUpDone={() => setFollowUp(null)}
        />
      ) : null}
    </>
  );
}

const render = (
  api: ReturnType<typeof apiFor>,
  options: { handle?: boolean } = {},
) =>
  renderSupport(<Page handle={options.handle ?? true} />, {
    api,
    grants: {},
  });

it('shows nothing while the agents are off and have nothing to say', async () => {
  const api = apiFor({ enabled: false });
  render(api);
  await waitFor(() => expect(api).toHaveBeenCalled());
  expect(screen.queryByRole('region', { name: copy.panelTitle })).toBeNull();
});

it('with nothing said yet, offers the common actions, the conversation being at the composer', async () => {
  render(apiFor({}));
  const panel = await screen.findByRole('region', { name: copy.panelTitle });
  const actions = screen.getByRole('group', { name: copy.sections.actions });
  // Replying and noting are the composer's own buttons: the panel offers what is elsewhere on the page.
  expect(
    [...actions.querySelectorAll('button, a')].map((item) => item.textContent),
  ).toEqual([copy.actions.searchKnowledge]);
  // Asking the assistant is beside Reply and Note, at the conversation's foot.
  expect(
    screen.queryByRole('group', { name: copy.sections.conversation }),
  ).toBeNull();
  expect(
    screen.queryByRole('group', { name: copy.sections.status }),
  ).toBeNull();
  expect(
    screen
      .getByRole('button', { name: copy.actions.searchKnowledge })
      .closest('a')
      ?.getAttribute('href'),
  ).toContain('/knowledge');
  expect(panel.textContent).not.toContain(copy.skillHint);
});

it('shows the investigation as where the ticket stands, with what it checked, what to avoid, and a follow-up', async () => {
  const at = new Date(Date.now() - 5 * 60_000).toISOString();
  const api = apiFor({
    summary: {
      state: 'ready',
      text: 'CSV export fails with E701, a known defect.',
      at,
      runId: 'inv-1',
      trigger: 'ticketCreated',
      stale: false,
    },
    investigation: {
      state: 'ready',
      runId: 'inv-1',
      trigger: 'ticketCreated',
      at,
      summary: 'CSV export fails with E701, a known defect.',
      avoid: ['Do not promise a fix date.'],
      sources: [
        { source: 'ticket', status: 'checked' },
        { source: 'companyTickets', status: 'checked', count: 2 },
        { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
        {
          source: 'codeAndReleases',
          status: 'skipped',
          reason: 'notSupported',
        },
      ],
      stale: false,
      failure: null,
    },
  });
  render(api);
  expect(
    await screen.findByText('CSV export fails with E701, a known defect.'),
  ).toBeTruthy();
  expect(
    screen.getByRole('group', { name: copy.sections.status }).textContent,
  ).toContain(copy.investigation.from);
  expect(screen.getByText('Do not promise a fix date.')).toBeTruthy();
  expect(
    screen.getByText(
      copy.investigation.sourcesSummary
        .replace('{{checked}}', '2')
        .replace('{{skipped}}', '2'),
    ),
  ).toBeTruthy();
  expect(
    screen.getByText(copy.investigation.reasons.noLinkedTask, { exact: false }),
  ).toBeTruthy();
  // There is no summary to ask for by itself any more: the next step writes it.
  expect(
    api.mock.calls.some(([call]) => call.path.endsWith('/agentSummary')),
  ).toBe(false);

  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: copy.followUp }));
  expect(
    screen.getByText(
      copy.followingUp.replace('{{name}}', copy.investigation.name),
    ),
  ).toBeTruthy();
  await user.type(
    screen.getByRole('textbox', { name: copy.assistantPlaceholder }),
    'Is that right?{Enter}',
  );
  await waitFor(() =>
    expect(
      api.mock.calls.find(([call]) =>
        call.path.endsWith('/assistant/messages'),
      )?.[0].json,
    ).toEqual({ text: 'Is that right?', runId: 'inv-1' }),
  );
});

it('says an investigation is under way, or that it did not finish, with its process', async () => {
  render(
    apiFor({
      investigation: {
        state: 'pending',
        runId: null,
        at: null,
        summary: null,
        avoid: [],
        sources: [],
        stale: false,
        failure: null,
      },
    }),
  );
  expect(
    await screen.findByRole('status', { name: copy.investigation.pending }),
  ).toBeTruthy();
  cleanup();
  render(
    apiFor({
      investigation: {
        state: 'failed',
        runId: null,
        at: null,
        summary: null,
        avoid: [],
        sources: [],
        stale: false,
        failure: { runId: 'inv-9', code: 'noAccess' },
      },
    }),
  );
  // With why, as its run says it.
  expect(
    await screen.findByText(
      `${copy.investigation.failed} ${enUS.agentRuns.failure.noAccess}`,
    ),
  ).toBeTruthy();
  expect(
    screen
      .getAllByRole('link')
      .some((link) => link.getAttribute('href')?.includes('agent-runs/inv-9')),
  ).toBe(true);
});

const asks = (api: ReturnType<typeof apiFor>) =>
  api.mock.calls.filter(
    ([call]) =>
      call.method === 'POST' && call.path === 'tickets/t-1/agentNextStep',
  );

it('shows the summary and asks once for it and the next step together when either is needed', async () => {
  const api = apiFor({
    summary: { state: 'needed', text: 'Old summary.' },
    nextStep: { state: 'needed', at: null, actions: [] },
  });
  render(api);
  expect(await screen.findByText('Old summary.')).toBeTruthy();
  // One request, one run: the summary has none of its own.
  await waitFor(() => expect(asks(api)).toHaveLength(1));
  expect(
    api.mock.calls.some(([call]) => call.path.endsWith('/agentSummary')),
  ).toBe(false);
  cleanup();
  // A finished ticket wants only its summary, asked for the same way.
  const done = apiFor({ summary: { state: 'needed', text: null } });
  render(done);
  await waitFor(() => expect(asks(done)).toHaveLength(1));
});

it('puts what to do next under the summary of the same run, in one part with one time and source', async () => {
  const at = new Date(Date.now() - 5 * 60_000).toISOString();
  render(
    apiFor({
      summary: {
        state: 'ready',
        text: 'Uploads fail over 10 MB.',
        at,
        runId: 'run-1',
        trigger: 'person',
        authorizedBy: { id: 'u-1', name: 'Lee' },
        stale: false,
      },
      nextStep: {
        state: 'ready',
        at,
        runId: 'run-1',
        trigger: 'person',
        authorizedBy: { id: 'u-1', name: 'Lee' },
        stale: false,
        actions: [{ suggestionId: 'n-1', kind: 'reply', reason: 'Waiting.' }],
      },
    }),
  );
  const status = await screen.findByRole('group', {
    name: copy.sections.status,
  });
  expect(within(status).getByText('Uploads fail over 10 MB.')).toBeTruthy();
  const steps = within(status).getByRole('region', {
    name: copy.nextStep.title,
  });
  expect(within(steps).getByText('Waiting.')).toBeTruthy();
  // Said once, by the summary: the next step brings no time, source or button of its own.
  expect(steps.querySelector('time')).toBeNull();
  expect(
    screen.getAllByRole('link', {
      name: `${enUS.agentSource.view}: Asked by Lee`,
    }),
  ).toHaveLength(1);
  expect(
    screen.queryByRole('button', { name: copy.nextStep.again }),
  ).toBeNull();
  expect(screen.getByRole('button', { name: copy.summaryAgain })).toBeTruthy();
});

it('says when the summary was written, and that a newer one is coming', async () => {
  const at = new Date(Date.now() - 3 * 60_000).toISOString();
  render(apiFor({ summary: { state: 'pending', text: 'Old summary.', at } }));
  expect(await screen.findByText('Old summary.')).toBeTruthy();
  const line = screen.getByText(
    (_, element) =>
      element?.tagName === 'P' &&
      (element.textContent ?? '').startsWith(copy.summaryAt),
  );
  expect(line.textContent).toContain(copy.summaryUpdating);
  expect(line.querySelector('time')?.getAttribute('datetime')).toBe(at);
});

it('writes an up-to-date summary again on the asker’s word', async () => {
  const at = new Date(Date.now() - 60 * 60_000).toISOString();
  const api = apiFor({
    summary: { state: 'ready', text: 'Old summary.', at },
  });
  render(api);
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: copy.summaryAgain }),
  );
  await waitFor(() =>
    expect(
      // Both halves of the answer are written again by the one run.
      asks(api)[0]?.[0].query,
    ).toEqual({ again: 'true' }),
  );
});

it('offers a failed summary again, without asking by itself', async () => {
  const api = apiFor({ summary: { state: 'failed', text: null } });
  render(api);
  const user = userEvent.setup();
  expect(await screen.findByText(copy.summaryFailed)).toBeTruthy();
  expect(asks(api)).toHaveLength(0);
  await user.click(screen.getByRole('button', { name: copy.retry }));
  await waitFor(() => expect(asks(api)).toHaveLength(1));
});

it('offers nothing of triage to decide: it sets tags and priority itself', async () => {
  render(apiFor({ summary: { state: 'ready', text: 'Locked out.' } }));
  expect(await screen.findByText('Locked out.')).toBeTruthy();
  expect(
    screen.queryByRole('group', { name: copy.sections.waiting }),
  ).toBeNull();
  expect(screen.queryByRole('button', { name: /Outage/ })).toBeNull();
});

it('says what to do next, each action doing it where the page does and counting as taken', async () => {
  const asked: ComposerRequest[] = [];
  function Composer(): null {
    useComposerRequests('t-1', (request) => asked.push(request));
    return null;
  }
  const api = apiFor({
    nextStep: {
      state: 'ready',
      at: new Date().toISOString(),
      actions: [
        {
          suggestionId: 'n-1',
          kind: 'askInfo',
          reason: 'No logs yet.',
          text: 'Please send the logs.',
        },
        { suggestionId: 'n-2', kind: 'note', reason: 'Write down the cause.' },
      ],
    },
  });
  renderSupport(
    <>
      <TicketAssistantPanel
        ticket={ticket()}
        revision={0}
        onAssisted={vi.fn()}
        onFollowUp={vi.fn()}
      />
      <Composer />
    </>,
    { api, grants: {} },
  );
  const user = userEvent.setup();
  expect(await screen.findByText('No logs yet.')).toBeTruthy();
  await user.click(
    screen.getByRole('button', { name: copy.nextStep.kinds.askInfo }),
  );
  expect(asked).toEqual([{ mode: 'reply', text: 'Please send the logs.' }]);
  await user.click(
    screen.getByRole('button', {
      name: `${copy.nextStep.dismiss} ${copy.nextStep.kinds.note}`,
    }),
  );
  await waitFor(() => {
    const paths = api.mock.calls.map(([call]) => call.path);
    expect(paths).toContain('tickets/t-1/agentNextStep/n-1/take');
    expect(paths).toContain('tickets/t-1/agentNextStep/n-2/dismiss');
  });
});

it('says a ticket is too short for a summary, in its place above what comes next', async () => {
  render(
    apiFor({
      summary: { state: 'none', text: null, at: null },
      nextStep: {
        state: 'ready',
        at: new Date().toISOString(),
        actions: [{ suggestionId: 'n-1', kind: 'reply', reason: 'Waiting.' }],
      },
    }),
  );
  expect(await screen.findByText('Waiting.')).toBeTruthy();
  expect(
    screen.getByRole('group', { name: copy.sections.status }).textContent,
  ).toContain(copy.summaryNone);
});

it('says when the next step was worked out, and works it out again on the asker’s word', async () => {
  const at = new Date(Date.now() - 10 * 60_000).toISOString();
  const api = apiFor({
    nextStep: {
      state: 'ready',
      at,
      actions: [{ suggestionId: 'n-1', kind: 'reply', reason: 'Waiting.' }],
    },
  });
  render(api);
  const user = userEvent.setup();
  const heading = await screen.findByRole('region', {
    name: copy.nextStep.title,
  });
  expect(heading.querySelector('time')?.getAttribute('datetime')).toBe(at);
  await user.click(screen.getByRole('button', { name: copy.nextStep.again }));
  await waitFor(() =>
    expect(
      api.mock.calls.find(
        ([call]) =>
          call.method === 'POST' && call.path === 'tickets/t-1/agentNextStep',
      )?.[0].query,
    ).toEqual({ again: 'true' }),
  );
});

it('asks for a next step by itself when one is needed, and says when nothing needs doing', async () => {
  const needed = apiFor({
    nextStep: { state: 'needed', at: null, actions: [] },
  });
  render(needed);
  await waitFor(() =>
    expect(
      needed.mock.calls.some(
        ([call]) =>
          call.method === 'POST' && call.path === 'tickets/t-1/agentNextStep',
      ),
    ).toBe(true),
  );
  cleanup();
  render(
    apiFor({
      nextStep: { state: 'ready', at: new Date().toISOString(), actions: [] },
    }),
  );
  expect(await screen.findByText(copy.nextStep.nothing)).toBeTruthy();
});

it('says why the customer agent hands the ticket to a person', async () => {
  render(
    apiFor({
      customerReply: {
        runId: 'r-1',
        status: 'succeeded',
        waiting: false,
        handoff: { reason: 'sensitive', note: 'They want a refund.' },
      },
    }),
  );
  expect(await screen.findByText('They want a refund.')).toBeTruthy();
  expect(
    screen.getByText(
      copy.handoffTitle.replace('{{reason}}', copy.handoffReasons.sensitive),
    ),
  ).toBeTruthy();
});

it('words a handover with no note by its reason alone', async () => {
  render(
    apiFor({
      customerReply: {
        runId: 'r-2',
        status: 'succeeded',
        waiting: false,
        handoff: { reason: 'requestedHuman', note: '' },
      },
    }),
  );
  expect(
    await screen.findByText(
      copy.handoffTitle.replace(
        '{{reason}}',
        copy.handoffReasons.requestedHuman,
      ),
    ),
  ).toBeTruthy();
});

it('says the agent replied by itself, and lets whoever handles the ticket mark it wrong', async () => {
  let flagged = false;
  const api = vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/flag')) {
      flagged = true;
      return { data: { flagged: true } };
    }
    return apiFor({
      customerReply: {
        runId: 'r-3',
        status: 'succeeded',
        waiting: false,
        handoff: null,
        sent: true,
        flagged,
      },
    })(call);
  });
  render(api);
  expect(await screen.findByText(copy.sentReply)).toBeTruthy();
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: copy.flag }));
  expect(await screen.findByText(copy.sentFlagged)).toBeTruthy();
  expect(
    api.mock.calls.some(
      ([call]) =>
        call.method === 'POST' &&
        call.path === 'tickets/t-1/agentReplies/r-3/flag',
    ),
  ).toBe(true);
  expect(screen.queryByRole('button', { name: copy.flag })).toBeNull();
  cleanup();

  render(
    apiFor({
      customerReply: {
        runId: 'r-3',
        status: 'succeeded',
        waiting: false,
        handoff: null,
        sent: true,
        flagged: false,
      },
    }),
    { handle: false },
  );
  expect(await screen.findByText(copy.sentReply)).toBeTruthy();
  expect(screen.queryByRole('button', { name: copy.flag })).toBeNull();
});

it('puts the same problem from other customers to the owner, who links it or turns it down', async () => {
  const group = {
    suggestionId: 'g-1',
    theme: 'Export times out',
    reason: 'Both spin, then fail.',
    confidence: 'certain',
    others: 3,
    // Those the viewer may see: one already linked to the task, one not. The third is only counted.
    tickets: [
      {
        id: 't-7',
        number: 7,
        title: 'Report will not download',
        company: 'Harbour Freight',
        linked: true,
      },
      {
        id: 't-9',
        number: 9,
        title: 'Export spins forever',
        company: 'Northwind',
        linked: false,
      },
    ],
    task: { id: 'task-1', number: 12, title: 'Fix export', done: true },
  };
  let decided = false;
  const api = vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/accept') || call.path.endsWith('/reject')) {
      decided = true;
      return { data: { task: { number: 12 }, created: false } };
    }
    return apiFor({ groups: decided ? [] : [group] })(call);
  });
  const onAssisted = vi.fn();
  renderSupport(
    <TicketAssistantPanel
      ticket={ticket()}
      revision={0}
      onAssisted={onAssisted}
      onFollowUp={vi.fn()}
    />,
    { api, grants: {} },
  );
  expect(await screen.findByText(group.theme)).toBeTruthy();
  expect(screen.getByText(copy.groupLabel)).toBeTruthy();
  expect(screen.queryByText(copy.groupUncertain)).toBeNull();
  // The other tickets are named, each a way to open it, so the owner can judge whether it is one problem.
  const list = within(screen.getByRole('list', { name: copy.groupTickets }));
  expect(
    list.getAllByRole('link').map((link) => link.getAttribute('href')),
  ).toEqual(['/tickets/everything/t-7', '/tickets/everything/t-9']);
  const rows = list.getAllByRole('listitem');
  expect(rows[0]!.textContent).toContain('#7');
  expect(rows[0]!.textContent).toContain('Report will not download');
  expect(rows[0]!.textContent).toContain('Harbour Freight');
  expect(rows[0]!.textContent).toContain(
    copy.groupTicketLinked.replace('{{number}}', '12'),
  );
  expect(rows[1]!.textContent).not.toContain(
    copy.groupTicketLinked.replace('{{number}}', '12'),
  );
  // One more reports it than is named here.
  expect(
    screen.getByText(copy.groupUnlisted_one.replace('{{count}}', '1')),
  ).toBeTruthy();
  // The task has a row of its own, as the ticket's task list draws one: its number, whether it is done, and a link
  // to it, so the button stays short.
  const task = screen.getByRole('link', { name: 'Fix export' });
  expect(task.getAttribute('href')).toContain('tasks/task-1');
  expect(task.parentElement!.textContent).toContain('T-12');
  expect(task.parentElement!.textContent).toContain(enUS.tasks.status.done);
  await userEvent.setup().click(
    screen.getByRole('button', {
      name: copy.groupLink.replace('{{number}}', '12'),
    }),
  );
  await waitFor(() => expect(onAssisted).toHaveBeenCalled());
  expect(
    api.mock.calls.some(
      ([call]) => call.path === 'tickets/t-1/agentGroups/g-1/accept',
    ),
  ).toBe(true);
  cleanup();

  // Turning it down is the suggestion's own reject; without a task, accepting creates one.
  decided = false;
  render(api);
  await screen.findByRole('button', {
    name: copy.groupLink.replace('{{number}}', '12'),
  });
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: copy.groupReject }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) => call.path === 'tickets/t-1/agentSuggestions/g-1/reject',
      ),
    ).toBe(true),
  );
  cleanup();
  render(apiFor({ groups: [{ ...group, confidence: undefined, task: null }] }));
  expect(
    await screen.findByRole('button', { name: copy.groupCreate }),
  ).toBeTruthy();
  expect(screen.getByText(copy.groupNoTask)).toBeTruthy();
  expect(screen.getByText(copy.groupUncertain)).toBeTruthy();
  expect(screen.getByText(copy.groupUncertainHint)).toBeTruthy();
  cleanup();
  render(apiFor({ groups: [group] }), { handle: false });
  await screen.findByText(group.theme);
  expect(screen.queryByRole('button', { name: copy.groupReject })).toBeNull();
});

it('offers to start the approval a customer’s request calls for, or to set it aside', async () => {
  const asked = {
    suggestionId: 'r-1',
    item: 'refund',
    amount: 1200,
    summary: 'Refund the doubled March fee.',
  };
  let dismissed = false;
  const api = vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/reject')) {
      dismissed = true;
      return { data: { rejected: true } };
    }
    return apiFor({ request: dismissed ? null : asked })(call);
  });
  render(api);
  expect(
    await screen.findByText(
      copy.requestTitle.replace('{{item}}', enUS.approvals.items.refund),
    ),
  ).toBeTruthy();
  expect(screen.getByText(asked.summary)).toBeTruthy();
  expect(
    screen
      .getByRole('button', { name: copy.requestStart })
      .getAttribute('href'),
  ).toContain('new-approval');
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: copy.requestDismiss }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) => call.path === 'tickets/t-1/agentSuggestions/r-1/reject',
      ),
    ).toBe(true),
  );
  cleanup();
  render(apiFor({ request: asked }), { handle: false });
  await screen.findByText(asked.summary);
  expect(screen.queryByRole('button', { name: copy.requestStart })).toBeNull();
});

it('says what started the summary and the next step, links each to its process, and marks them out of date', async () => {
  const at = new Date(Date.now() - 60 * 60_000).toISOString();
  render(
    apiFor({
      summary: {
        state: 'ready',
        text: 'Uploads fail over 10 MB.',
        at,
        runId: 'run-s',
        trigger: 'person',
        authorizedBy: { id: 'u-1', name: 'Lee' },
        stale: true,
      },
      nextStep: {
        state: 'ready',
        at,
        runId: 'run-n',
        trigger: 'customerMessage',
        authorizedBy: null,
        stale: false,
        actions: [],
      },
    }),
  );
  expect(await screen.findByText('Uploads fail over 10 MB.')).toBeTruthy();
  const source = enUS.agentSource;
  expect(
    screen
      .getByRole('link', { name: `${source.view}: Asked by Lee` })
      .getAttribute('href'),
  ).toContain('agent-runs/run-s');
  expect(
    screen
      .getByRole('link', { name: `${source.view}: ${source.customerMessage}` })
      .getAttribute('href'),
  ).toContain('agent-runs/run-n');
  // Only the summary read less than the timeline has now; it can be written again.
  expect(screen.getAllByText(copy.stale)).toHaveLength(1);
  expect(screen.getByRole('button', { name: copy.summaryAgain })).toBeTruthy();
});

it('keeps an out-of-date next step marked while a newer one is being written', async () => {
  render(
    apiFor({
      nextStep: {
        state: 'pending',
        at: new Date(Date.now() - 60 * 60_000).toISOString(),
        runId: 'run-n',
        trigger: 'person',
        authorizedBy: { id: 'u-1', name: 'Lee' },
        stale: true,
        actions: [],
      },
    }),
  );
  // What is shown was read before the latest entries, though a newer one is on its way.
  expect(await screen.findByText(copy.stale)).toBeTruthy();
});
