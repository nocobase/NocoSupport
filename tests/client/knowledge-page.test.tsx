import { realtimeClientToken } from '@nocobase/app-client';
import knowledge from '@nocobase/app-plugin-knowledge/client';
import type { ApiCall } from '@nocobase/app-testing/client';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useNavigate } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import KnowledgePage from '../../client/pages/support/knowledge/index.js';
import { apiError, renderSupport } from '../helpers/support-client.js';

// The knowledge base's page as it opens, against the knowledge plugin's API: what it reads at each stage, the space's
// home mounting beside the view once the tree arrives, the subscription coming ready, a change announced.

const access = { read: true, propose: true, edit: true, manage: true };
const tree = {
  data: [
    {
      space: {
        scope: 'help',
        scopeId: '',
        id: null,
        title: null,
        inherited: false,
        access,
      },
      docs: [],
    },
  ],
};

let capabilitiesAnswer: () => unknown;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'knowledge/capabilities')
    return capabilitiesAnswer();
  if (call.method === 'GET' && call.path === 'knowledge/spaces') return tree;
  if (call.method === 'GET' && call.path === 'knowledge/proposals')
    return { data: [], meta: { page: 1, pageSize: 100, total: 0 } };
  if (call.method === 'GET' && call.path === 'knowledge/indexing')
    return { data: [], meta: { enabled: true } };
  return apiError(404, 'NOT_HANDLED');
});
const gets = (path: string) =>
  api.mock.calls.filter(([call]) => call.method === 'GET' && call.path === path)
    .length;
const counts = () => ({
  capabilities: gets('knowledge/capabilities'),
  spaces: gets('knowledge/spaces'),
  indexing: gets('knowledge/indexing'),
});
const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 400)));

function Pages() {
  const navigate = useNavigate();
  return (
    <>
      <button type='button' onClick={() => void navigate('/elsewhere')}>
        Leave
      </button>
      <button type='button' onClick={() => void navigate('/knowledge')}>
        Enter
      </button>
      <Routes>
        <Route path='/knowledge' element={<KnowledgePage />} />
        <Route path='/elsewhere' element={null} />
      </Routes>
    </>
  );
}

/** The page with the realtime topic it watches held, to be told it is ready, or of a change, by hand. */
async function render() {
  const watches: {
    topic: string;
    onReady?: () => void;
    onEvent?: (event: unknown) => void;
  }[] = [];
  await renderSupport(<Pages />, {
    route: '/knowledge',
    grants: {},
    api,
    plugins: [knowledge({ routes: false })],
    services: (app) => {
      const realtime = app.container.resolve(realtimeClientToken);
      vi.spyOn(realtime, 'watch').mockImplementation((topic, options) => {
        watches.push({ topic, ...(options as object) });
        return { close: vi.fn(), retry: vi.fn() } as never;
      });
    },
  });
  const topicWatches = () =>
    watches.filter((watch) => watch.topic === 'knowledge');
  return {
    ready: () =>
      act(() => {
        for (const watch of topicWatches()) watch.onReady?.();
      }),
    changed: () =>
      act(() => {
        for (const watch of topicWatches()) watch.onEvent?.({ payload: {} });
      }),
    watching: () => topicWatches().length > 0,
  };
}

beforeEach(() => {
  // A desktop's width, where the space's home shows beside the tree.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: !query.includes('max-width'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollTo ??= () => undefined;
  api.mockClear();
  capabilitiesAnswer = () => ({
    data: { proposals: true, semanticSearch: true },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it('reads what the knowledge base can do once as it opens, and again once each time it comes ready or changes', async () => {
  const page = await render();
  // The tree returned and the space's home mounted beside the view: it takes the view's answer.
  await waitFor(() => expect(counts().indexing).toBe(1));
  await settle();
  expect(counts()).toEqual({ capabilities: 1, spaces: 1, indexing: 1 });
  // The subscription comes ready: what changed between the first read and it is read again, once each.
  await waitFor(() => expect(page.watching()).toBe(true));
  await page.ready();
  await settle();
  expect(counts()).toEqual({ capabilities: 2, spaces: 2, indexing: 2 });
  // A change announced: read again, once each.
  await page.changed();
  await settle();
  expect(counts()).toEqual({ capabilities: 3, spaces: 3, indexing: 3 });
  // Entered again: read again, as on any page entered again, once.
  await userEvent.click(screen.getByRole('button', { name: 'Leave' }));
  await settle();
  const before = counts().capabilities;
  await userEvent.click(screen.getByRole('button', { name: 'Enter' }));
  await waitFor(() => expect(counts().capabilities).toBe(before + 1));
  await settle();
  expect(counts().capabilities).toBe(before + 1);
});

it('reads what the knowledge base can do again as the space’s home mounts when the first read failed', async () => {
  let failed = false;
  capabilitiesAnswer = () => {
    if (failed) return { data: { proposals: true, semanticSearch: true } };
    failed = true;
    return apiError(500);
  };
  await render();
  await waitFor(() => expect(counts().indexing).toBe(1));
  await settle();
  // The view's read failed, leaving nothing to keep: the home, mounting after it, reads again.
  expect(counts().capabilities).toBe(2);
});
