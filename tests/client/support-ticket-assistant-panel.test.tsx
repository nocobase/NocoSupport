import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { TicketAssistantPanel } from '../../client/pages/support/tickets/detail/assistant-panel.js';
import {
  type ComposerRequest,
  useComposerRequests,
  usePublishReplyAvailability,
} from '../../client/pages/support/tickets/detail/composer-requests.js';
import type { TicketDetail } from '../../client/pages/support/tickets/types.js';
import { apiError, renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.ticketAgent;

const ticket = (handle = true) =>
  ({
    id: 't-1',
    version: 4,
    tags: [{ id: 'tag-0', name: 'Old', color: 'gray' }],
    can: { handle },
  }) as unknown as TicketDetail;

const tagSuggestion = {
  id: 's-1',
  action: 'addTag',
  value: 'tag-1',
  tag: { id: 'tag-1', name: 'Outage', color: 'red' },
  reason: 'Everyone is locked out.',
  createdAt: '2026-11-07T08:00:00.000Z',
};
const prioritySuggestion = {
  id: 's-2',
  action: 'setPriority',
  value: 'urgent',
  tag: null,
  reason: 'Everyone is locked out.',
  createdAt: '2026-11-07T08:00:00.000Z',
};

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
          suggestions: [],
          ...insights,
        },
      };
    if (call.path.endsWith('/assistant'))
      return { data: { enabled: true, running: false, messages: [] } };
    if (call.method === 'PATCH') return onPatch();
    return { data: {} };
  });
}

const render = (
  api: ReturnType<typeof apiFor>,
  options: { handle?: boolean } = {},
) =>
  renderSupport(
    <TicketAssistantPanel
      ticket={ticket(options.handle ?? true)}
      revision={0}
      onAssisted={vi.fn()}
    />,
    { api, grants: {} },
  );

it('shows nothing while the agents are off and have nothing to say', async () => {
  const api = apiFor({ enabled: false });
  render(api);
  await waitFor(() => expect(api).toHaveBeenCalled());
  expect(screen.queryByRole('region', { name: copy.panelTitle })).toBeNull();
});

it('with nothing said yet, offers the common actions and the conversation in one panel', async () => {
  const asked: ComposerRequest[] = [];
  function Composer(): null {
    useComposerRequests('t-1', (request) => asked.push(request));
    return null;
  }
  const api = apiFor({});
  renderSupport(
    <>
      <TicketAssistantPanel
        ticket={ticket()}
        revision={0}
        onAssisted={vi.fn()}
      />
      <Composer />
    </>,
    { api, grants: {} },
  );
  const panel = await screen.findByRole('region', { name: copy.panelTitle });
  expect(
    screen.getByRole('group', { name: copy.sections.actions }),
  ).toBeTruthy();
  expect(
    screen.getByRole('group', { name: copy.sections.conversation }),
  ).toBeTruthy();
  expect(
    screen.queryByRole('group', { name: copy.sections.status }),
  ).toBeNull();
  const user = userEvent.setup();
  await user.click(
    screen.getByRole('button', { name: copy.actions.draftReply }),
  );
  await user.click(
    screen.getByRole('button', { name: copy.actions.writeNote }),
  );
  expect(asked).toEqual([{ mode: 'reply', draft: true }, { mode: 'note' }]);
  expect(
    screen
      .getByRole('button', { name: copy.actions.searchKnowledge })
      .closest('a')
      ?.getAttribute('href'),
  ).toContain('/knowledge');
  expect(panel.textContent).toContain(copy.skillHint);
});

it('keeps Draft a reply grey, saying why, while the ticket takes no reply, and opens no note in its place', async () => {
  const asked: ComposerRequest[] = [];
  const reason = 'The customer can’t see this ticket.';
  function Composer(): ReactElement {
    const [canReply, setCanReply] = useState(false);
    usePublishReplyAvailability('t-1', canReply, canReply ? null : reason);
    useComposerRequests('t-1', (request) => asked.push(request));
    return (
      <button type='button' onClick={() => setCanReply(true)}>
        portal on
      </button>
    );
  }
  const api = apiFor({});
  renderSupport(
    <>
      <TicketAssistantPanel
        ticket={ticket()}
        revision={0}
        onAssisted={vi.fn()}
      />
      <Composer />
    </>,
    { api, grants: {} },
  );
  await screen.findByRole('region', { name: copy.panelTitle });
  const draft = () =>
    screen.getByRole('button', {
      name: copy.actions.draftReply,
    }) as HTMLButtonElement;
  expect(draft().disabled).toBe(true);
  const explained = copy.actions.draftUnavailable.replace('{{reason}}', reason);
  expect(draft().getAttribute('aria-describedby')).toBe(
    screen.getByText(explained).id,
  );
  const user = userEvent.setup();
  await user.click(draft());
  expect(asked).toEqual([]);
  // A reply possible again: it asks for one.
  await user.click(screen.getByRole('button', { name: 'portal on' }));
  await waitFor(() => expect(draft().disabled).toBe(false));
  expect(screen.queryByText(explained)).toBeNull();
  await user.click(draft());
  expect(asked).toEqual([{ mode: 'reply', draft: true }]);
});

it('offers no writing to whoever cannot handle the ticket', async () => {
  render(apiFor({}), { handle: false });
  await screen.findByRole('region', { name: copy.panelTitle });
  expect(
    screen.queryByRole('button', { name: copy.actions.draftReply }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', { name: copy.actions.writeNote }),
  ).toBeNull();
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
  // Opening the ticket asks for no summary of its own.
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

it('shows the summary and asks for one by itself only when one is needed', async () => {
  const api = apiFor({ summary: { state: 'needed', text: 'Old summary.' } });
  render(api);
  expect(await screen.findByText('Old summary.')).toBeTruthy();
  await waitFor(() =>
    expect(
      api.mock.calls.filter(([call]) => call.path.endsWith('/agentSummary')),
    ).toHaveLength(1),
  );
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
      api.mock.calls.find(([call]) => call.path.endsWith('/agentSummary'))?.[0]
        .query,
    ).toEqual({ again: 'true' }),
  );
});

it('offers a failed summary again, without asking by itself', async () => {
  const api = apiFor({ summary: { state: 'failed', text: null } });
  render(api);
  const user = userEvent.setup();
  expect(await screen.findByText(copy.summaryFailed)).toBeTruthy();
  expect(
    api.mock.calls.some(([call]) => call.path.endsWith('/agentSummary')),
  ).toBe(false);
  await user.click(screen.getByRole('button', { name: copy.retry }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(([call]) => call.path.endsWith('/agentSummary')),
    ).toBe(true),
  );
});

it('offers what triage proposes among what waits on people, accepted one by one or all at once through the ticket', async () => {
  const api = apiFor({
    summary: { state: 'ready', text: 'Locked out.' },
    suggestions: [
      { ...tagSuggestion, runId: 'run-t' },
      { ...prioritySuggestion, runId: 'run-t' },
    ],
  });
  const onAssisted = vi.fn();
  renderSupport(
    <TicketAssistantPanel
      ticket={ticket()}
      revision={0}
      onAssisted={onAssisted}
    />,
    { api, grants: {} },
  );
  const proposals = await screen.findByRole('group', {
    name: copy.triage.title,
  });
  expect(
    screen.getByRole('group', { name: copy.sections.waiting }),
  ).toContainElement(proposals);
  // Why it proposes them, and its process a click away.
  expect(screen.getByText('Everyone is locked out.')).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: enUS.agentSource.view, exact: true })
      .getAttribute('href'),
  ).toContain('agent-runs/run-t');

  const user = userEvent.setup();
  await user.click(
    screen.getByRole('button', { name: `${copy.accept} Outage` }),
  );
  await waitFor(() =>
    expect(
      api.mock.calls.find(([call]) => call.method === 'PATCH')?.[0].json,
    ).toEqual({
      version: 4,
      suggestionIds: ['s-1'],
      tagIds: ['tag-0', 'tag-1'],
    }),
  );
  // The ticket is read again, as after anything else the panel changes.
  await waitFor(() => expect(onAssisted).toHaveBeenCalled());

  await user.click(screen.getByRole('button', { name: copy.acceptAll }));
  await waitFor(() =>
    expect(
      api.mock.calls.filter(([call]) => call.method === 'PATCH').at(-1)?.[0]
        .json,
    ).toMatchObject({
      suggestionIds: ['s-1', 's-2'],
      tagIds: ['tag-0', 'tag-1'],
      priority: 'urgent',
    }),
  );
});

it('rejects a proposal and reads what waits again', async () => {
  const api = apiFor({ suggestions: [tagSuggestion, prioritySuggestion] });
  render(api);
  const insightsReads = () =>
    api.mock.calls.filter(([call]) => call.path.endsWith('/agentInsights'))
      .length;
  await screen.findByRole('group', { name: copy.triage.title });
  const before = insightsReads();
  const user = userEvent.setup();
  await user.click(
    screen.getByRole('button', { name: `${copy.reject} Outage` }),
  );
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'POST' &&
          call.path.endsWith('/agentSuggestions/s-1/reject'),
      ),
    ).toBe(true),
  );
  await waitFor(() => expect(insightsReads()).toBeGreaterThan(before));
});

it('says a proposal was settled since it was read, by a newer message or a person, and changes nothing', async () => {
  const onAssisted = vi.fn();
  const api = apiFor({ suggestions: [prioritySuggestion] }, () =>
    apiError(409, 'SUGGESTION_SETTLED'),
  );
  renderSupport(
    <TicketAssistantPanel
      ticket={ticket()}
      revision={0}
      onAssisted={onAssisted}
    />,
    { api, grants: {} },
  );
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', {
      name: `${copy.accept} ${copy.setPriority}`,
    }),
  );
  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    copy.settled,
  );
  expect(onAssisted).not.toHaveBeenCalled();
});

it('offers triage proposals only to someone who may handle the ticket; the timeline keeps their record', async () => {
  render(
    apiFor({
      summary: { state: 'ready', text: 'Locked out.' },
      suggestions: [tagSuggestion, prioritySuggestion],
    }),
    { handle: false },
  );
  expect(await screen.findByText('Locked out.')).toBeTruthy();
  expect(screen.queryByRole('group', { name: copy.triage.title })).toBeNull();
  expect(screen.queryByRole('button', { name: copy.acceptAll })).toBeNull();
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
    others: 2,
    task: { id: 'task-1', number: 12, title: 'Fix export' },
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
    />,
    { api, grants: {} },
  );
  expect(
    await screen.findByText(copy.groupTitle.replace('{{theme}}', group.theme)),
  ).toBeTruthy();
  await userEvent.setup().click(
    screen.getByRole('button', {
      name: copy.groupLink
        .replace('{{number}}', '12')
        .replace('{{title}}', 'Fix export'),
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
    name: copy.groupLink
      .replace('{{number}}', '12')
      .replace('{{title}}', 'Fix export'),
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
  render(apiFor({ groups: [{ ...group, task: null }] }));
  expect(
    await screen.findByRole('button', { name: copy.groupCreate }),
  ).toBeTruthy();
  cleanup();
  render(apiFor({ groups: [group] }), { handle: false });
  await screen.findByText(copy.groupTitle.replace('{{theme}}', group.theme));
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
