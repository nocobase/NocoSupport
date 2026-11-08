import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { TicketAgentCard } from '../../client/pages/support/tickets/detail/agent-card.js';
import type { Triage } from '../../client/pages/support/tickets/detail/agent-triage-data.js';
import { TriageActivity } from '../../client/pages/support/tickets/detail/agent-triage.js';
import type { TicketFormat } from '../../client/pages/support/tickets/format.js';
import type { TicketDetail } from '../../client/pages/support/tickets/types.js';
import { renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.ticketAgent;

const ticket = {
  id: 't-1',
  version: 4,
  status: 'open',
  tags: [{ id: 'tag-0', name: 'Old', color: 'gray' }],
  can: { handle: true },
} as unknown as TicketDetail;

const format = {
  fullDateTime: (iso: string) => iso,
} as unknown as TicketFormat;

const waiting: Triage = {
  runId: 'run-1',
  at: '2026-11-08T10:00:00.000Z',
  priority: 'high',
  reason: 'The upload fails before the deadline.',
  suggestions: [
    {
      id: 's-1',
      action: 'addTag',
      value: 'tag-1',
      tag: { id: 'tag-1', name: 'Workflow', color: 'blue' },
      status: 'pending',
      decidedBy: null,
      decidedAt: null,
    },
    {
      id: 's-2',
      action: 'setPriority',
      value: 'high',
      tag: null,
      status: 'pending',
      decidedBy: null,
      decidedAt: null,
    },
  ],
};

const api = () =>
  vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/agentInsights'))
      return {
        data: {
          enabled: true,
          summary: { state: 'none', text: null },
          triagePending: false,
          customerReply: null,
          suggestions: [],
        },
      };
    if (call.method === 'PATCH') return { data: ticket };
    return { data: {} };
  });

it('accepts one proposal, or all of them, through the ticket as the card does', async () => {
  const calls = api();
  const onSaved = vi.fn();
  renderSupport(
    <TriageActivity
      triage={waiting}
      format={format}
      decisions={{ ticket, onSaved, onNotFound: vi.fn() }}
    />,
    { api: calls, grants: {} },
  );
  const user = userEvent.setup();
  expect(
    await screen.findByText(new RegExp(`^${copy.triage.waiting}`, 'u')),
  ).toBeTruthy();
  await user.click(
    screen.getByRole('button', { name: `${copy.accept} Workflow` }),
  );
  await waitFor(() =>
    expect(
      calls.mock.calls.find(([call]) => call.method === 'PATCH')?.[0].json,
    ).toEqual({
      version: 4,
      suggestionIds: ['s-1'],
      tagIds: ['tag-0', 'tag-1'],
    }),
  );
  await waitFor(() => expect(onSaved).toHaveBeenCalled());

  await user.click(screen.getByRole('button', { name: copy.acceptAll }));
  await waitFor(() =>
    expect(
      calls.mock.calls.filter(([call]) => call.method === 'PATCH').at(-1)?.[0]
        .json,
    ).toMatchObject({
      suggestionIds: ['s-1', 's-2'],
      tagIds: ['tag-0', 'tag-1'],
      priority: 'high',
    }),
  );
});

it('rejects a proposal, and the Agent card beside it reads its suggestions again', async () => {
  const calls = api();
  renderSupport(
    <>
      <TicketAgentCard ticket={ticket} revision={0} onAssisted={vi.fn()} />
      <TriageActivity
        triage={waiting}
        format={format}
        decisions={{ ticket, onSaved: vi.fn(), onNotFound: vi.fn() }}
      />
    </>,
    { api: calls, grants: {} },
  );
  const insightsReads = () =>
    calls.mock.calls.filter(([call]) => call.path.endsWith('/agentInsights'))
      .length;
  await waitFor(() => expect(insightsReads()).toBe(1));
  const user = userEvent.setup();
  await user.click(
    screen.getByRole('button', { name: `${copy.reject} Workflow` }),
  );
  await waitFor(() =>
    expect(
      calls.mock.calls.some(
        ([call]) =>
          call.method === 'POST' &&
          call.path.endsWith('/agentSuggestions/s-1/reject'),
      ),
    ).toBe(true),
  );
  await waitFor(() => expect(insightsReads()).toBe(2));
});

it('is only the record of what became of them when there is nothing left to decide or no one to decide it', async () => {
  renderSupport(<TriageActivity triage={waiting} format={format} />, {
    api: api(),
    grants: {},
  });
  expect(await screen.findByText(/Agent triage/u)).toBeTruthy();
  expect(screen.queryByRole('button', { name: copy.acceptAll })).toBeNull();
  expect(
    screen.queryByText(new RegExp(`^${copy.triage.waiting}`, 'u')),
  ).toBeNull();
});
