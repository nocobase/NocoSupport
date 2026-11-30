import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { AgentDraft } from '../../client/pages/support/tickets/detail/agent-draft.js';
import { AgentWordsTranslationContext } from '../../client/pages/support/tickets/detail/agent-words-context.js';
import { usePublishInvestigationFreshness } from '../../client/pages/support/tickets/detail/investigation-freshness.js';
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

/** `askNow` as the reply box's own button asks for a draft; the card itself offers none. */
const render = (
  api: ReturnType<typeof apiFor>,
  onUse = vi.fn(),
  askNow = false,
) => {
  renderSupport(<AgentDraft ticketId='t-1' onUse={onUse} askNow={askNow} />, {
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
  const onUse = render(api, vi.fn(), true);
  const user = userEvent.setup();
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
  render(api, vi.fn(), true);
  const user = userEvent.setup();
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
  render(api, vi.fn(), true);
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

it('names an automatic reply by its level, and says only when it was written, the title opening how', async () => {
  const api = apiFor(
    run({
      id: 'run-9',
      kind: 'reply',
      level: 'suggest',
      trigger: 'ticketCreated',
      finishedAt: '2026-11-25T09:00:00.000Z',
    }),
    true,
    { runId: 'run-9', waiting: true },
  );
  render(api);
  expect(await screen.findByText(copy.replyTitleTrial)).toBeTruthy();
  // The title opens how it was written; its time is a time.
  const title = screen.getByRole('link', {
    name: `${enUS.agentSource.view}: ${copy.replyTitleTrial}`,
  });
  expect(title.getAttribute('href')).toContain('agent-runs/run-9');
  expect(document.querySelector('time')?.closest('a')).toBeNull();
  // Not what started it: it always starts by itself.
  expect(screen.queryByText(enUS.agentSource.ticketCreated)).toBeNull();
  // The title is the one way to how it was written; the other link is the article it cites, under its label, opening
  // its page in the help center, as the customer reads it.
  expect(
    screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.includes('agent-runs')),
  ).toHaveLength(1);
  expect(screen.getByText(copy.draftSources)).toBeTruthy();
  const source = screen.getByRole('link', { name: 'Sign-in spins' });
  expect(source.getAttribute('href')).toContain('/help/d-1');
  expect(source.getAttribute('target')).toBe('_blank');
});

it('shows a handover where the reply is written, with why, when and the gap it noted', async () => {
  const api = apiFor(
    run({
      id: 'run-9',
      kind: 'reply',
      level: 'suggest',
      finishedAt: '2026-11-25T09:00:00.000Z',
      draft: {
        text: '',
        answerable: false,
        gap: 'Scan to open',
        citations: [],
      },
    }),
    true,
    {
      runId: 'run-9',
      waiting: false,
      handoff: { reason: 'noKnowledge', note: 'Nothing covers QR codes.' },
    },
  );
  render(api);
  // Titled as the reply it prepares is, why it handed over the line under it.
  expect(await screen.findByText(copy.replyTitleTrial)).toBeTruthy();
  expect(
    screen.getByText(
      copy.handoffLine.replace('{{reason}}', copy.handoffReasons.noKnowledge),
    ),
  ).toBeTruthy();
  expect(screen.getByText('Nothing covers QR codes.')).toBeTruthy();
  expect(
    screen
      .getByRole('link', {
        name: `${enUS.agentSource.view}: ${copy.replyTitleTrial}`,
      })
      .getAttribute('href'),
  ).toContain('agent-runs/run-9');
  expect(
    screen.getByRole('link', { name: copy.draftGapNoted }).getAttribute('href'),
  ).toContain('/knowledge-gaps');
  // Nothing to put in the editor and nothing to reject; asking for a draft is the reply box's own button.
  expect(screen.queryByRole('button', { name: copy.draftUse })).toBeNull();
  expect(screen.queryByRole('button', { name: copy.reject })).toBeNull();
  expect(screen.queryByRole('button', { name: copy.draft })).toBeNull();
});

it('words a handover with no note by its reason alone', async () => {
  const api = apiFor(
    run({
      id: 'run-9',
      kind: 'reply',
      draft: { text: '', answerable: false, gap: null, citations: [] },
    }),
    true,
    {
      runId: 'run-9',
      waiting: false,
      handoff: { reason: 'requestedHuman', note: '' },
    },
  );
  render(api);
  expect(
    await screen.findByText(
      copy.handoffLine.replace(
        '{{reason}}',
        copy.handoffReasons.requestedHuman,
      ),
    ),
  ).toBeTruthy();
  expect(screen.queryByRole('link', { name: copy.draftGapNoted })).toBeNull();
});

it('puts the follow-up drafted for a done task in the reply box, naming the task', async () => {
  const api = vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/agentInsights'))
      return {
        data: {
          enabled: true,
          customerReply: null,
          followUp: { runId: 'run-9' },
        },
      };
    if (call.path.endsWith('/agentDrafts/run-9'))
      return {
        data: run({
          id: 'run-9',
          kind: 'followUp',
          taskTitle: 'Fix the cache',
          draft: {
            text: 'It is fixed: update to 2.3.1 and try again.',
            answerable: false,
            gap: null,
            citations: [],
          },
        }),
      };
    throw new Error(`Unexpected call: ${call.path}`);
  });
  const onUse = render(api as never);
  expect(
    await screen.findByText(
      copy.followUpTitle.replace('{{task}}', 'Fix the cache'),
    ),
  ).toBeTruthy();
  // It rests on the task, so the knowledge base's silence is nothing to remark on.
  expect(screen.queryByText(copy.draftNoSource)).toBeNull();
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: copy.draftUse }));
  expect(onUse).toHaveBeenCalledWith(
    'It is fixed: update to 2.3.1 and try again.',
    'run-9',
  );
});

it('asks by itself when the page asked for a draft, and says it agrees with the investigation', async () => {
  const api = apiFor(
    run({
      draft: {
        text: 'XLSX export works meanwhile.',
        answerable: true,
        gap: null,
        citations: [{ docId: 'd-1', title: 'E701', scope: 'help' }],
        basis: { investigationRunId: 'inv-1', at: null },
      },
    }),
  );
  const onAsked = vi.fn();
  renderSupport(
    <AgentDraft ticketId='t-1' onUse={vi.fn()} askNow onAsked={onAsked} />,
    { api, grants: {} },
  );
  expect(await screen.findByText(copy.draftBasis)).toBeTruthy();
  expect(onAsked).toHaveBeenCalledTimes(1);
  expect(
    api.mock.calls.filter(
      ([call]) => call.method === 'POST' && call.path.endsWith('/agentDrafts'),
    ),
  ).toHaveLength(1);
  expect(
    screen
      .getAllByRole('link')
      .some((link) => link.getAttribute('href')?.includes('agent-runs/inv-1')),
  ).toBe(true);
});

it('keeps the basis of a draft whose investigation went out of date, saying so, and so for one replaced by a newer', async () => {
  const api = apiFor(
    run({
      draft: {
        text: 'XLSX export works meanwhile.',
        answerable: true,
        gap: null,
        citations: [],
        basis: { investigationRunId: 'inv-1', at: null },
      },
    }),
  );
  function Panel(): ReactElement {
    const [shown, setShown] = useState({ runId: 'inv-1', stale: false });
    usePublishInvestigationFreshness(
      't-1',
      {
        runId: shown.runId,
        stale: shown.stale,
        noteEntryId: null,
        on: true,
        pending: false,
      },
      () => undefined,
    );
    return (
      <>
        <button
          type='button'
          onClick={() => setShown({ runId: 'inv-1', stale: true })}
        >
          customer wrote
        </button>
        <button
          type='button'
          onClick={() => setShown({ runId: 'inv-2', stale: false })}
        >
          looked again
        </button>
      </>
    );
  }
  renderSupport(
    <>
      <Panel />
      <AgentDraft ticketId='t-1' onUse={vi.fn()} askNow />
    </>,
    { api, grants: {} },
  );
  expect(await screen.findByText(copy.draftBasis)).toBeTruthy();
  expect(screen.queryByText(copy.draftBasisStale)).toBeNull();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'customer wrote' }));
  expect(await screen.findByText(copy.draftBasisStale)).toBeTruthy();
  // Still there, still linked: the draft rests on it.
  expect(screen.getByText(copy.draftBasis)).toBeTruthy();
  expect(
    screen
      .getAllByRole('link')
      .some((link) => link.getAttribute('href')?.includes('agent-runs/inv-1')),
  ).toBe(true);
  await user.click(screen.getByRole('button', { name: 'looked again' }));
  expect(screen.getByText(copy.draftBasisStale)).toBeTruthy();
});

it('opens with what the page read beforehand in place, before its own reads answer', async () => {
  // Reads that never answer: anything shown came from what it was given.
  const api = vi.fn(() => new Promise<never>(() => undefined));
  const prepared = {
    runId: 'run-1',
    waiting: true,
    handoff: null,
  };
  renderSupport(
    <AgentDraft
      ticketId='t-1'
      onUse={vi.fn()}
      insightsData={{ data: { enabled: true, customerReply: prepared } }}
      preparedRun={{
        data: {
          ...run(),
          kind: 'reply',
          level: 'suggest',
          taskTitle: null,
          approval: null,
        } as never,
      }}
    />,
    { api: api as never, grants: {} },
  );
  expect(
    await screen.findByText('Clear the cache and try again.'),
  ).toBeTruthy();
});

it('sends a draft as it is, and is gone once sent', async () => {
  const api = apiFor(run());
  const onSend = vi.fn((_text: string, _runId: string, onSent: () => void) => {
    onSent();
    return Promise.resolve();
  });
  renderSupport(
    <AgentDraft
      ticketId='t-1'
      onUse={vi.fn()}
      onSend={onSend}
      teamLanguage='en-US'
      askNow
    />,
    { api, grants: {} },
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.draftSend }));
  expect(onSend).toHaveBeenCalledWith(
    'Clear the cache and try again.',
    'run-1',
    expect.any(Function),
  );
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: copy.draftSend })).toBeNull(),
  );
});

it('translates a draft in another language for the colleague, and only for them', async () => {
  const base = apiFor(
    run({
      draft: {
        text: 'Hola, borre la caché del navegador y vuelva a intentarlo, por favor.',
        answerable: true,
        gap: null,
        citations: [],
      },
    }),
  );
  const api = vi.fn((call: ApiCall) =>
    call.path.endsWith('/textTranslations')
      ? {
          data: {
            runId: 'tr-1',
            text: 'Clear the browser cache and try again.',
            kept: false,
          },
        }
      : base(call),
  );
  const onSend = vi.fn(() => Promise.resolve());
  // The page offers it where translating is on; the colleague reads the application in English.
  renderSupport(
    <AgentWordsTranslationContext value={{ ticketId: 't-1', enabled: true }}>
      <AgentDraft ticketId='t-1' onUse={vi.fn()} onSend={onSend} askNow />
    </AgentWordsTranslationContext>,
    { api, grants: {} },
  );
  const user = userEvent.setup();
  // The translate icon on the card's title line, as a message's: its languages, the reader's among them.
  await user.click(
    await screen.findByRole('button', {
      name: enUS.tickets.translation.translate,
    }),
  );
  await user.click(await screen.findByRole('menuitem', { name: /^English/u }));
  expect(
    await screen.findByText('Clear the browser cache and try again.'),
  ).toBeTruthy();
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({
      path: 'tickets/t-1/textTranslations',
      json: {
        text: 'Hola, borre la caché del navegador y vuelva a intentarlo, por favor.',
        language: 'en-US',
      },
    }),
  );
  // What goes to the customer stays the draft's own words.
  await user.click(screen.getByRole('button', { name: copy.draftSend }));
  expect(onSend).toHaveBeenCalledWith(
    'Hola, borre la caché del navegador y vuelva a intentarlo, por favor.',
    'run-1',
    expect.any(Function),
  );
});

it('offers translating a draft in the colleague’s language too, saying it needs none into that one', async () => {
  const api = apiFor(run());
  renderSupport(
    <AgentWordsTranslationContext value={{ ticketId: 't-1', enabled: true }}>
      <AgentDraft ticketId='t-1' onUse={vi.fn()} askNow />
    </AgentWordsTranslationContext>,
    { api, grants: {} },
  );
  expect(
    await screen.findByText('Clear the cache and try again.'),
  ).toBeTruthy();
  const user = userEvent.setup();
  await user.click(
    screen.getByRole('button', { name: enUS.tickets.translation.translate }),
  );
  await user.click(await screen.findByRole('menuitem', { name: /^English/u }));
  expect(
    await screen.findByText(
      enUS.tickets.translation.noneNeeded.replace('{{language}}', 'English'),
    ),
  ).toBeTruthy();
  expect(api).not.toHaveBeenCalledWith(
    expect.objectContaining({ path: 'tickets/t-1/textTranslations' }),
  );
});

it('translates a handover’s note from the icon on its title line, as a draft is, whatever language the note is in', async () => {
  const base = apiFor(
    run({
      id: 'run-9',
      kind: 'reply',
      level: 'suggest',
      finishedAt: '2026-11-25T09:00:00.000Z',
      draft: { text: '', answerable: false, gap: null, citations: [] },
    }),
    true,
    {
      runId: 'run-9',
      waiting: false,
      handoff: { reason: 'noKnowledge', note: '没有资料讲二维码。' },
    },
  );
  const api = vi.fn((call: ApiCall) =>
    call.path.endsWith('/textTranslations')
      ? { data: { text: 'Nothing covers QR codes.', kept: false } }
      : base(call),
  );
  renderSupport(
    <AgentWordsTranslationContext value={{ ticketId: 't-1', enabled: true }}>
      <AgentDraft ticketId='t-1' onUse={vi.fn()} />
    </AgentWordsTranslationContext>,
    { api, grants: {} },
  );
  expect(await screen.findByText('没有资料讲二维码。')).toBeTruthy();
  // Nothing is offered under it for being in another language than the viewer's.
  expect(screen.queryByText(/English/u)).toBeNull();
  const user = userEvent.setup();
  await user.click(
    screen.getByRole('button', { name: enUS.tickets.translation.translate }),
  );
  await user.click(await screen.findByRole('menuitem', { name: /^English/u }));
  expect(await screen.findByText('Nothing covers QR codes.')).toBeTruthy();
});

it('names the solved tickets whose replies it drew on, each opening its ticket', async () => {
  const api = apiFor(
    run({
      draft: {
        text: 'Clear the cache and sign in again.',
        answerable: true,
        gap: null,
        citations: [{ docId: 'd-1', title: 'Sign-in spins', scope: 'help' }],
        solvedBefore: [{ id: 'tk-12', number: 12 }],
      },
    }),
  );
  render(api, vi.fn(), true);
  expect(await screen.findByText(copy.draftSolvedBefore)).toBeTruthy();
  expect(
    screen
      .getAllByRole('link')
      .some((link) =>
        link.getAttribute('href')?.endsWith('/tickets/everything/tk-12'),
      ),
  ).toBe(true);
});
