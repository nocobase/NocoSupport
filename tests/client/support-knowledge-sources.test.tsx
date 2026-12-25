import { realtimeClientToken } from '@nocobase/app-client';
import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import KnowledgeSourceEditor from '../../client/pages/support/knowledge-sources/editor.js';
import KnowledgeSourcesPage from '../../client/pages/support/knowledge-sources/index.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

const manager: Grants = { 'kb:kb.knowledge': ['read.all', 'edit.all'] };
const reader: Grants = { 'kb:kb.knowledge': ['read.all'] };
const copy = enUS.knowledgeSources;

const docs = {
  id: 's-1',
  title: 'Product docs',
  url: 'https://docs.example.com/sitemap.xml',
  kind: 'sitemap',
  pathPrefix: '/guide/',
  frequency: 'daily',
  enabled: true,
  folderId: 'f-1',
  status: 'idle',
  lastSyncAt: '2026-11-09T02:41:00.000Z',
  lastOutcome: 'partial',
  lastError: 'ROBOTS_DISALLOWED',
  pageCount: 120,
  failedCount: 2,
  createdAt: '2026-11-08T00:00:00.000Z',
  updatedAt: '2026-11-08T00:00:00.000Z',
};

function page(grants: Grants, listed: Record<string, unknown> = docs) {
  const api = vi.fn((call: ApiCall) => {
    if (call.method === 'GET' && call.path === 'knowledgeSources')
      return { data: [listed], meta: { total: 1 } };
    if (
      call.method === 'GET' &&
      call.path === 'knowledgeSources/s-1/pages' &&
      call.query?.q === 'nothing'
    )
      return { data: [] };
    if (
      call.method === 'GET' &&
      call.path === 'knowledgeSources/s-1/pages' &&
      call.query?.q
    )
      return {
        data: [
          {
            id: 'p-2',
            url: 'https://docs.example.com/guide/install',
            title: 'Install',
            docId: 'd-2',
            error: null,
            fetchedAt: '2026-11-09T02:41:00.000Z',
            lastSeenAt: '2026-11-09T02:41:00.000Z',
            excerpt: 'Run the installer and wait.',
          },
        ],
      };
    if (call.method === 'GET' && call.path === 'knowledgeSources/s-1/pages')
      return {
        data: [
          {
            id: 'p-1',
            url: 'https://docs.example.com/guide/private',
            title: 'Private',
            docId: null,
            error: 'ROBOTS_DISALLOWED',
            fetchedAt: null,
            lastSeenAt: '2026-11-09T02:41:00.000Z',
          },
          {
            id: 'p-2',
            url: 'https://docs.example.com/guide/install',
            title: 'Install',
            docId: 'd-2',
            error: null,
            fetchedAt: '2026-11-09T02:41:00.000Z',
            lastSeenAt: '2026-11-09T02:41:00.000Z',
          },
        ],
      };
    if (call.method === 'GET' && call.path === 'knowledgeSources/s-1/pages/p-1')
      return {
        data: {
          id: 'p-1',
          url: 'https://docs.example.com/guide/private',
          title: 'Private',
          docId: null,
          error: 'ROBOTS_DISALLOWED',
          fetchedAt: null,
          lastSeenAt: '2026-11-09T02:41:00.000Z',
          content: null,
        },
      };
    if (call.method === 'GET' && call.path === 'knowledgeSources/s-1/pages/p-2')
      return {
        data: {
          id: 'p-2',
          url: 'https://docs.example.com/guide/install',
          title: 'Install',
          docId: 'd-2',
          error: null,
          fetchedAt: '2026-11-09T02:41:00.000Z',
          lastSeenAt: '2026-11-09T02:41:00.000Z',
          content: '# Install\n\nRun the installer.',
        },
      };
    if (call.method === 'POST' && call.path === 'knowledgeSources')
      return { data: { ...docs, id: 's-2', status: 'syncing' } };
    if (call.method === 'POST' && call.path === 'knowledgeSources/s-1/cancel')
      return { data: docs };
    if (call.method === 'PUT' && call.path === 'knowledgeSources/s-1')
      return { data: docs };
    if (call.method === 'POST' && call.path === 'knowledgeSources/s-1/sync')
      return { data: { ...docs, status: 'syncing' } };
    throw new Error(`Unexpected ${call.method} ${call.path}`);
  });
  renderSupport(
    <Routes>
      <Route path='/knowledge-sources' element={<KnowledgeSourcesPage />}>
        <Route path='new' element={<KnowledgeSourceEditor />} />
        <Route path=':sourceId/edit' element={<KnowledgeSourceEditor />} />
      </Route>
    </Routes>,
    {
      route: '/knowledge-sources',
      grants,
      api,
      // Realtime hooks stay real; no connection is opened.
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

it('lists each source with its articles, its last sync and the pages it could not keep', async () => {
  page(manager);
  expect(await screen.findByText('Product docs')).toBeInTheDocument();
  expect(screen.getByText('120')).toBeInTheDocument();
  expect(screen.getByText(copy.outcome.partial)).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole('button', {
      name: copy.failedPages_other.replace('{{count}}', '2'),
    }),
  );
  const dialog = await screen.findByRole('dialog');
  // The pages on the left, failures first; the first is shown on the right, with why it could not be kept.
  const list = await within(dialog).findByRole('list');
  const [failedPage, keptPage] = within(list).getAllByRole('button');
  expect(failedPage).toHaveTextContent(
    'https://docs.example.com/guide/private',
  );
  expect(failedPage).toHaveTextContent(copy.errors.ROBOTS_DISALLOWED);
  expect(failedPage).toHaveAttribute('aria-current', 'true');
  expect(
    await within(dialog).findByRole('heading', {
      name: 'https://docs.example.com/guide/private',
    }),
  ).toBeInTheDocument();
  // A page read well shows the text kept of it beside the list.
  await userEvent.click(keptPage!);
  expect(
    await within(dialog).findByText('Run the installer.'),
  ).toBeInTheDocument();
  expect(keptPage).toHaveAttribute('aria-current', 'true');
  expect(within(list).getAllByRole('button')).toHaveLength(2);
  // A search reaches the pages' text too; the list reads as it does without one, the words marked.
  await userEvent.type(
    within(dialog).getByRole('searchbox', { name: copy.searchPages }),
    'install',
  );
  await waitFor(() =>
    expect(within(list).getAllByRole('button')).toHaveLength(1),
  );
  expect(
    within(list).getByText('Install', { selector: 'mark' }),
  ).toBeInTheDocument();
  expect(
    within(dialog).queryByText('Run the installer and wait.'),
  ).not.toBeInTheDocument();
  // Nothing found reads as one message, with a way back to every page.
  const search = within(dialog).getByRole('searchbox', {
    name: copy.searchPages,
  });
  await userEvent.clear(search);
  await userEvent.type(search, 'nothing');
  expect(
    await within(dialog).findByText(copy.noMatch.replace('{{q}}', 'nothing')),
  ).toBeInTheDocument();
  await userEvent.click(
    within(dialog).getByRole('button', { name: copy.clearSearch }),
  );
  expect(
    await within(dialog).findByRole('heading', { name: 'Install' }),
  ).toBeInTheDocument();
  expect(search).toHaveValue('');
});

it('adds a source and starts a sync now', async () => {
  const api = page(manager);
  await userEvent.click(
    await screen.findByRole('button', { name: copy.syncNow }),
  );
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({
      method: 'POST',
      path: 'knowledgeSources/s-1/sync',
    }),
  );

  await userEvent.click(screen.getByRole('button', { name: copy.add }));
  const dialog = await screen.findByRole('dialog');
  await userEvent.click(
    within(dialog).getByRole('button', { name: copy.save }),
  );
  // Each empty field says so under itself, and the first has the focus.
  expect(
    await within(dialog).findAllByText(enUS.formFeedback.required),
  ).toHaveLength(2);
  await waitFor(() =>
    expect(
      within(dialog).getByLabelText(`${copy.fields.title}*`),
    ).toHaveFocus(),
  );
  await userEvent.type(
    within(dialog).getByLabelText(`${copy.fields.title}*`),
    'Guides',
  );
  await userEvent.type(
    within(dialog).getByLabelText(`${copy.fields.url}*`),
    'https://guides.example.com/sitemap.xml',
  );
  await userEvent.type(
    within(dialog).getByLabelText(copy.fields.pathPrefix),
    '/en/',
  );
  await userEvent.type(
    within(dialog).getByLabelText(copy.fields.excludePaths),
    '/en/old/',
  );
  await userEvent.click(
    within(dialog).getByRole('button', { name: copy.save }),
  );
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({
      method: 'POST',
      path: 'knowledgeSources',
      json: {
        title: 'Guides',
        url: 'https://guides.example.com/sitemap.xml',
        kind: 'sitemap',
        pathPrefix: '/en/',
        excludePaths: '/en/old/',
        frequency: 'daily',
        enabled: true,
      },
    }),
  );
});

it('opens a source in a drawer from its row and saves what changed', async () => {
  const api = page(manager);
  await userEvent.click(await screen.findByText('Product docs'));
  const drawer = await screen.findByRole('dialog');
  expect(
    within(drawer).getByRole('heading', { name: copy.edit }),
  ).toBeInTheDocument();
  const prefix = within(drawer).getByLabelText(copy.fields.pathPrefix);
  expect(prefix).toHaveValue('/guide/');
  await userEvent.clear(prefix);
  await userEvent.type(prefix, '/zh-CN/guides');
  await userEvent.click(
    within(drawer).getByRole('button', { name: copy.save }),
  );
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({
      method: 'PUT',
      path: 'knowledgeSources/s-1',
      json: expect.objectContaining({ pathPrefix: '/zh-CN/guides' }),
    }),
  );
});

it('shows how far a running sync has got', async () => {
  page(manager, { ...docs, status: 'syncing', syncTotal: 202, syncDone: 40 });
  expect(
    await screen.findByText(
      copy.syncingProgress
        .replace('{{done}}', '40')
        .replace('{{total}}', '202'),
    ),
  ).toBeInTheDocument();
});

it('stops a running sync from its row', async () => {
  const api = page(manager, {
    ...docs,
    status: 'syncing',
    syncTotal: 202,
    syncDone: 40,
  });
  expect(
    screen.queryByRole('button', { name: copy.syncNow }),
  ).not.toBeInTheDocument();
  await userEvent.click(await screen.findByRole('button', { name: copy.stop }));
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({
      method: 'POST',
      path: 'knowledgeSources/s-1/cancel',
    }),
  );
  expect(screen.getByText('Product docs')).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('reads a source off its schedule as synced by hand only, in the list and its form', async () => {
  page(manager, { ...docs, enabled: false });
  expect(await screen.findByText(copy.frequency.manual)).toBeInTheDocument();
  await userEvent.click(screen.getByText('Product docs'));
  const drawer = await screen.findByRole('dialog');
  expect(
    within(drawer).getByRole('combobox', { name: copy.fields.frequency }),
  ).toHaveTextContent(copy.frequency.manual);
  expect(within(drawer).queryByRole('switch')).not.toBeInTheDocument();
});

it('shows a source being synced locked in its drawer', async () => {
  const api = page(manager, { ...docs, status: 'syncing' });
  await userEvent.click(await screen.findByText('Product docs'));
  const drawer = await screen.findByRole('dialog');
  expect(
    await within(drawer).findByText(copy.lockedWhileSyncing),
  ).toBeInTheDocument();
  expect(within(drawer).getByLabelText(`${copy.fields.title}*`)).toBeDisabled();
  expect(
    within(drawer).getByRole('button', { name: copy.save }),
  ).toBeDisabled();
  expect(api).not.toHaveBeenCalledWith(
    expect.objectContaining({ method: 'PUT' }),
  );
});

it('leaves a reader with the list and nothing to change', async () => {
  page(reader);
  expect(await screen.findByText('Product docs')).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: copy.add }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: copy.syncNow }),
  ).not.toBeInTheDocument();
  // What was read is open to them.
  await userEvent.click(screen.getByRole('button', { name: copy.readPages }));
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
});
