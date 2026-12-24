import { realtimeClientToken } from '@nocobase/app-client';
import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import KnowledgeGapDrawer from '../../client/pages/support/knowledge-gaps/advice.js';
import KnowledgeGapsPage from '../../client/pages/support/knowledge-gaps/index.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

const manager: Grants = { 'kb:kb.knowledge': ['read.all', 'edit.all'] };
const reader: Grants = { 'kb:kb.knowledge': ['read.all'] };
const copy = enUS.knowledgeGaps;

const ticket = { id: 't-1', number: 53, title: 'Import stuck at 60%' };
const advice = {
  placement: 'existing',
  target: { docId: 'd-1', title: 'Importing history', scope: 'help' },
  section: 'Steps',
  title: null,
  visibility: null,
  reason: 'It covers importing but not an import that stops.',
  outline: ['What to check first', 'How to resume'],
  content: null,
  unknowns: ['Is it always a large attachment?'],
};
const gap = (withAdvice: boolean, given: object = advice) => ({
  id: 'g-1',
  question: 'What to do when an import stops at 60%',
  status: 'open',
  ticket,
  createdAt: '2026-11-25T02:00:00.000Z',
  advice: withAdvice ? given : null,
  advisedAt: withAdvice ? '2026-11-26T02:00:00.000Z' : null,
});

function page(
  grants: Grants,
  route: string,
  advised: boolean,
  given: object = advice,
  shown: object = gap(advised, given),
) {
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'supportKnowledgeGaps')
      return { data: [shown], meta: { total: 1 } };
    if (call.method === 'GET' && call.path === 'supportKnowledgeGaps/g-1')
      return { data: shown };
    if (
      call.method === 'POST' &&
      call.path === 'supportKnowledgeGaps/g-1/advice'
    )
      return { data: gap(true, given) };
    throw new Error(`Unexpected ${call.method} ${call.path}`);
  });
  renderSupport(
    <Routes>
      <Route path='/knowledge-gaps' element={<KnowledgeGapsPage />}>
        <Route path=':gapId' element={<KnowledgeGapDrawer />} />
      </Route>
    </Routes>,
    {
      route,
      grants,
      api,
      services: (app) => {
        const realtime = app.container.resolve(realtimeClientToken);
        vi.spyOn(realtime, 'watch').mockReturnValue({
          close: vi.fn(),
        } as never);
        vi.spyOn(realtime, 'subscribe').mockReturnValue(vi.fn());
        vi.spyOn(realtime, 'onOpen').mockReturnValue(vi.fn());
      },
    },
  );
  return api;
}

const advised = (api: ReturnType<typeof page>) =>
  api.mock.calls.filter(
    ([call]) => call.method === 'POST' && call.path.endsWith('/advice'),
  );

it('says in the list where each gap belongs, once asked, and opens the gap from its question', async () => {
  page(manager, '/knowledge-gaps', true);
  const question = await screen.findByRole('link', {
    name: 'What to do when an import stops at 60%',
  });
  expect(
    screen.getByText(
      copy.placements.existing.replace('{{title}}', 'Importing history'),
    ),
  ).toBeInTheDocument();
  await userEvent.click(question);
  const drawer = await screen.findByRole('dialog');
  expect(within(drawer).getByText('What to check first')).toBeInTheDocument();
  expect(within(drawer).getByText(copy.noContent)).toBeInTheDocument();
  expect(
    within(drawer).getByText('Is it always a large attachment?'),
  ).toBeInTheDocument();
  // The way to the article, in the drawer's footer.
  expect(screen.getByText(copy.openArticle).closest('a')).toHaveAttribute(
    'href',
    '/knowledge?space=help&doc=d-1',
  );
});

it('asks for advice on a gap without any only when someone who may edit the knowledge base asks, never on opening it', async () => {
  const api = page(manager, '/knowledge-gaps/g-1', false);
  const drawer = await screen.findByRole('dialog');
  const ask = await within(drawer).findByRole('button', { name: copy.advise });
  // Opening asked the model for nothing.
  expect(advised(api)).toHaveLength(0);
  await userEvent.click(ask);
  await waitFor(() => expect(advised(api)).toHaveLength(1));
  expect(
    await within(drawer).findByText('What to check first'),
  ).toBeInTheDocument();
  cleanup();

  const read = page(reader, '/knowledge-gaps/g-1', false);
  expect(await screen.findByText(copy.noAdvice)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: copy.advise })).toBeNull();
  expect(advised(read)).toHaveLength(0);
});

it('says when an internal article already answers it, to be written up for customers, with the way to both', async () => {
  page(manager, '/knowledge-gaps/g-1', true, {
    ...advice,
    placement: 'publish',
    target: { docId: 'd-9', title: 'Import runbook', scope: 'internal' },
    section: null,
    title: 'When an import stops',
    visibility: 'public',
    reason: 'The runbook has the answer; customers cannot read it.',
  });
  const drawer = await screen.findByRole('dialog');
  expect(
    await within(drawer).findByText(
      copy.placements.publish
        .replace('{{source}}', 'Import runbook')
        .replace('{{title}}', 'When an import stops'),
    ),
  ).toBeInTheDocument();
  expect(screen.getByText(copy.newArticle).closest('a')).toHaveAttribute(
    'href',
    '/knowledge?space=help',
  );
  expect(
    screen.getByText(copy.openInternalArticle).closest('a'),
  ).toHaveAttribute('href', '/knowledge?space=internal&doc=d-9');
});

it('lists the resolved gaps on a tab of their own, saying who resolved each and when, with nothing to resolve', async () => {
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'supportKnowledgeGaps')
      return {
        data: [
          {
            ...gap(false),
            status: 'resolved',
            resolvedAt: '2026-11-28T02:00:00.000Z',
            resolvedBy: { id: 'u-1', name: 'Wang Siqi' },
          },
        ],
        meta: { total: 1, counts: { open: 4, resolved: 1 } },
      };
    if (
      call.method === 'POST' &&
      call.path === 'supportKnowledgeGaps/g-1/reopen'
    )
      return { data: { reopened: true } };
    throw new Error(`Unexpected ${call.method} ${call.path}`);
  });
  renderSupport(
    <Routes>
      <Route path='/knowledge-gaps' element={<KnowledgeGapsPage />} />
    </Routes>,
    { route: '/knowledge-gaps?status=resolved', grants: manager, api },
  );
  expect(
    await screen.findByRole('link', {
      name: 'What to do when an import stops at 60%',
    }),
  ).toBeInTheDocument();
  expect(
    api.mock.calls.some(
      ([call]) =>
        call.path === 'supportKnowledgeGaps' &&
        (call.query as Record<string, unknown> | undefined)?.status ===
          'resolved',
    ),
  ).toBe(true);
  // The two tabs, each counted, this one current.
  const resolvedTab = screen.getByRole('link', {
    name: new RegExp(`^${copy.tabs.resolved}\\s*1$`, 'u'),
  });
  expect(resolvedTab).toHaveAttribute('aria-current', 'page');
  expect(
    screen.getByRole('link', {
      name: new RegExp(`^${copy.tabs.open}\\s*4$`, 'u'),
    }),
  ).toHaveAttribute('href', '/knowledge-gaps');
  expect(screen.getByText(/^Wang Siqi · /u)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: copy.resolve })).toBeNull();
  // It can be put back among the open ones.
  await userEvent.click(screen.getByRole('button', { name: copy.reopen }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'POST' &&
          call.path === 'supportKnowledgeGaps/g-1/reopen',
      ),
    ).toBe(true),
  );
});

it('offers no advice on a gap from a ticket the reader may not view, and says why', async () => {
  const hidden = {
    data: { ...gap(false), ticket: null, ticketHidden: true },
  };
  page(manager, '/knowledge-gaps/g-1', false, advice, hidden.data);
  expect(await screen.findByText(copy.ticketHidden)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: copy.advise })).toBeNull();
});

it('gets a gap advice from its row for someone who may edit the knowledge base, and says only that there is none to a reader', async () => {
  const api = page(manager, '/knowledge-gaps', false);
  await userEvent.click(
    await screen.findByRole('button', { name: copy.advise }),
  );
  await waitFor(() => expect(advised(api)).toHaveLength(1));
  cleanup();
  page(reader, '/knowledge-gaps', false);
  expect(await screen.findByText(copy.noAdviceYet)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: copy.advise })).toBeNull();
});
