import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { TicketAgentCard } from '../../client/pages/support/tickets/detail/agent-card.js';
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
    if (call.method === 'PATCH') return onPatch();
    return { data: {} };
  });
}

const render = (
  api: ReturnType<typeof apiFor>,
  options: { handle?: boolean; onAgentsOn?: (on: boolean) => void } = {},
) =>
  renderSupport(
    <TicketAgentCard
      ticket={ticket(options.handle ?? true)}
      revision={0}
      onAssisted={vi.fn()}
      onAgentsOn={options.onAgentsOn}
    />,
    { api, grants: {} },
  );

it('shows nothing while the agents are off and have nothing to say', async () => {
  const api = apiFor({ enabled: false });
  render(api);
  await waitFor(() => expect(api).toHaveBeenCalled());
  expect(screen.queryByRole('region', { name: copy.title })).toBeNull();
});

it('tells the page the agents are on, which offers the assistant beside the composer, and draws nothing with nothing to say', async () => {
  const onAgentsOn = vi.fn();
  render(apiFor({}), { onAgentsOn });
  await waitFor(() => expect(onAgentsOn).toHaveBeenCalledWith(true));
  expect(screen.queryByRole('region', { name: copy.title })).toBeNull();
  expect(screen.queryByRole('button', { name: copy.ask })).toBeNull();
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

it('leaves what triage proposes to the timeline', async () => {
  render(
    apiFor({
      summary: { state: 'ready', text: 'Locked out.' },
      suggestions: [tagSuggestion, prioritySuggestion],
    }),
  );
  expect(await screen.findByText('Locked out.')).toBeTruthy();
  expect(screen.queryByText(copy.suggestions)).toBeNull();
  expect(screen.queryByText('Everyone is locked out.')).toBeNull();
  expect(screen.queryByRole('button', { name: copy.acceptAll })).toBeNull();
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
      <TicketAgentCard ticket={ticket()} revision={0} onAssisted={vi.fn()} />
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
  expect(screen.getByRole('heading', { name: copy.summary })).toBeTruthy();
  expect(screen.getByText(copy.summaryNone)).toBeTruthy();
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
    <TicketAgentCard ticket={ticket()} revision={0} onAssisted={onAssisted} />,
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
      problemType: { value: 'bug', runId: 'run-t' },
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
  // The ticket's problem type, accepted from triage, with that triage a click away.
  expect(screen.getByText(enUS.problemTypes.bug)).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: source.view, exact: true })
      .getAttribute('href'),
  ).toContain('agent-runs/run-t');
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
