import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { TicketAgentCard } from '../../client/pages/support/tickets/detail/agent-card.js';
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
  options: { handle?: boolean; onSaved?: () => void } = {},
) =>
  renderSupport(
    <TicketAgentCard
      ticket={ticket(options.handle ?? true)}
      onSaved={options.onSaved ?? vi.fn()}
      onNotFound={vi.fn()}
      revision={0}
      onAssisted={vi.fn()}
    />,
    { api, grants: {} },
  );

it('shows nothing while the agents are off and have nothing to say', async () => {
  const api = apiFor({ enabled: false });
  render(api);
  await waitFor(() => expect(api).toHaveBeenCalled());
  expect(screen.queryByRole('region', { name: copy.title })).toBeNull();
});

it('offers the assistant while they are on, even with nothing to say', async () => {
  render(apiFor({}));
  expect(await screen.findByRole('button', { name: copy.ask })).toBeTruthy();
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

it('accepts one suggestion through the ticket, keeping the tags it has', async () => {
  const onSaved = vi.fn();
  const api = apiFor({ suggestions: [tagSuggestion, prioritySuggestion] });
  render(api, { onSaved });
  const user = userEvent.setup();
  expect(await screen.findByText('Everyone is locked out.')).toBeTruthy();
  await user.click(
    screen.getByRole('button', { name: `${copy.accept} Outage` }),
  );
  await waitFor(() => {
    const patch = api.mock.calls.find(([call]) => call.method === 'PATCH');
    expect(patch?.[0].json).toEqual({
      version: 4,
      suggestionIds: ['s-1'],
      tagIds: ['tag-0', 'tag-1'],
    });
  });
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
});

it('accepts them all at once', async () => {
  const api = apiFor({ suggestions: [tagSuggestion, prioritySuggestion] });
  render(api);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.acceptAll }));
  await waitFor(() => {
    const patch = api.mock.calls.find(([call]) => call.method === 'PATCH');
    expect(patch?.[0].json).toEqual({
      version: 4,
      suggestionIds: ['s-1', 's-2'],
      tagIds: ['tag-0', 'tag-1'],
      priority: 'urgent',
    });
  });
});

it('rejects one, and who cannot handle the ticket only reads', async () => {
  const api = apiFor({ suggestions: [tagSuggestion] });
  render(api);
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: `${copy.reject} Outage` }),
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
  cleanup();
  render(apiFor({ suggestions: [tagSuggestion] }), { handle: false });
  expect(await screen.findByText('Everyone is locked out.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Outage/ })).toBeNull();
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
    <TicketAgentCard
      ticket={ticket()}
      onSaved={vi.fn()}
      onNotFound={vi.fn()}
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
