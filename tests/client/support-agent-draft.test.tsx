import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { AgentDraft } from '../../client/pages/support/tickets/detail/agent-draft.js';
import { renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.ticketAgent;

const run = (overrides: Record<string, unknown> = {}) => ({
  id: 'run-1',
  status: 'succeeded',
  stale: false,
  draft: {
    text: 'Clear the cache and try again.',
    answerable: true,
    gap: null,
    citations: [{ docId: 'd-1', title: 'Sign-in spins', scope: 'help' }],
  },
  ...overrides,
});

function apiFor(
  answer: Record<string, unknown>,
  enabled = true,
  prepared: Record<string, unknown> | null = null,
) {
  return vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/agentInsights'))
      return { data: { enabled, customerReply: prepared } };
    if (call.path.endsWith('/reject')) return { data: { rejected: true } };
    if (call.path.includes('/agentDrafts')) return { data: answer };
    throw new Error(`Unexpected call: ${call.path}`);
  });
}

const render = (api: ReturnType<typeof apiFor>, onUse = vi.fn()) => {
  renderSupport(<AgentDraft ticketId='t-1' onUse={onUse} />, {
    api,
    grants: {},
  });
  return onUse;
};

it('offers nothing while the agents are off', async () => {
  const api = apiFor(run(), false);
  render(api);
  await waitFor(() => expect(api).toHaveBeenCalled());
  expect(screen.queryByRole('button', { name: copy.draft })).toBeNull();
});

it('shows a draft with what it rests on, and only ever hands it over', async () => {
  const api = apiFor(run());
  const onUse = render(api);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.draft }));
  expect(await screen.findByText('Sign-in spins')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: copy.draftUse }));
  expect(onUse).toHaveBeenCalledWith('Clear the cache and try again.', 'run-1');
  expect(
    api.mock.calls.filter(([call]) => call.path.includes('/entries')),
  ).toEqual([]);
});

it('says when nothing backs it, and sets it aside when asked', async () => {
  const api = apiFor(
    run({
      draft: {
        text: 'Which version are you on?',
        answerable: false,
        gap: 'Which versions are supported?',
        citations: [],
      },
    }),
  );
  render(api);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.draft }));
  expect(await screen.findByText(new RegExp(copy.draftGapNoted))).toBeTruthy();
  await user.click(screen.getByRole('button', { name: copy.reject }));
  await waitFor(() =>
    expect(api.mock.calls.some(([call]) => call.path.endsWith('/reject'))).toBe(
      true,
    ),
  );
});

it('will not hand over a draft the customer has overtaken', async () => {
  const api = apiFor(run({ stale: true }));
  render(api);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.draft }));
  expect(await screen.findByText(copy.draftStale)).toBeTruthy();
  expect(screen.queryByRole('button', { name: copy.draftUse })).toBeNull();
});

it('shows what the customer agent prepared without being asked', async () => {
  const api = apiFor(run({ id: 'run-9' }), true, {
    runId: 'run-9',
    waiting: true,
  });
  const onUse = render(api);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.draftUse }));
  expect(onUse).toHaveBeenCalledWith('Clear the cache and try again.', 'run-9');
  expect(
    api.mock.calls.some(
      ([call]) => call.method === 'POST' && call.path.endsWith('/agentDrafts'),
    ),
  ).toBe(false);
});
