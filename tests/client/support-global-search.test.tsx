import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { SidebarProvider } from '../../client/components/ui/sidebar.js';
import {
  GlobalSearchProvider,
  SearchBrandButton,
} from '../../client/pages/support/global-search.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

// jsdom has no layout: cmdk measures its list and scrolls the chosen item into view.
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  Element.prototype.scrollIntoView = () => {};
  // A desktop's width: the sidebar is no phone's sheet.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const copy = enUS.globalSearch;

/** The search as the shell has it: its icon beside the brand, in the sidebar, and the shortcut on any page. */
const search = (
  <SidebarProvider>
    <GlobalSearchProvider>
      <SearchBrandButton />
    </GlobalSearchProvider>
  </SidebarProvider>
);

// Pages the viewer may open: every kind but contacts; tasks and approvals only their own.
const grants: Grants = {
  'page:support.tickets': ['access'],
  'page:support.tasks': ['access'],
  'page:support.approvals': ['access'],
  'page:support.companies': ['access'],
  'composite:support.tickets': ['view'],
};

const ticket = (n: number) => ({
  id: `ticket-${n}`,
  number: 100 + n,
  title: `Export to PDF cuts amounts ${n}`,
  status: 'open',
  company: { id: 'c1', name: 'Huaxin Telecom', shortName: 'Huaxin' },
  contact: null,
});

function searchApi() {
  return vi.fn((call: ApiCall) => {
    if (call.path === 'tickets')
      return { data: [ticket(1), ticket(2)], meta: { total: 2 } };
    if (call.path === 'tasks')
      // Its list refuses: the kind is left out, the rest still show.
      return apiError(403, 'TASK_VIEW_DENIED');
    if (call.path === 'approvals') return { data: [], meta: { total: 0 } };
    if (call.path === 'companies')
      return {
        data: [{ id: 'c1', name: 'Export Logistics', shortName: null }],
        meta: { total: 7 },
      };
    throw new Error(`Unexpected call: ${call.path}`);
  });
}

it('searches every kind the viewer may open from ⌘K, each as its list searches, and opens what is chosen', async () => {
  const api = searchApi();
  await renderSupport(search, { route: '/', grants, api });
  const user = userEvent.setup();

  await screen.findByRole('button', { name: copy.label });
  await user.keyboard('{Control>}k{/Control}');
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByText(copy.hint)).toBeTruthy();

  await user.type(within(dialog).getByRole('combobox'), 'export');
  expect(
    await within(dialog).findByText(`${enUS.globalSearch.groups.tickets} · 2`),
  ).toBeTruthy();
  // Each list is asked with the words and a handful of rows; tasks and approvals in the viewer's own view.
  const asked = (path: string) =>
    api.mock.calls.find(([call]) => call.path === path)?.[0].query;
  expect(asked('tickets')).toMatchObject({
    q: 'export',
    view: 'all',
    pageSize: '5',
  });
  expect(asked('tasks')).toMatchObject({
    q: 'export',
    view: 'mine',
    status: 'all',
  });
  expect(asked('approvals')).toMatchObject({ q: 'export', view: 'mine' });
  // Contacts' page is not the viewer's: not searched.
  expect(api.mock.calls.some(([call]) => call.path === 'contacts')).toBe(false);

  // A refused kind and an empty one show no group; more than shown offers the whole list.
  expect(
    within(dialog).queryByText(
      new RegExp(`^${enUS.globalSearch.groups.tasks}`),
    ),
  ).toBeNull();
  expect(
    within(dialog).queryByText(
      new RegExp(`^${enUS.globalSearch.groups.approvals}`),
    ),
  ).toBeNull();
  expect(
    within(dialog).getByText(
      copy.showAll.replace('{{list}}', enUS.globalSearch.groups.companies),
    ),
  ).toBeTruthy();

  // Enter opens the first record found.
  await user.keyboard('{Enter}');
  await waitFor(() =>
    expect(screen.getByTestId('location').textContent).toBe(
      '/tickets/everything/ticket-1',
    ),
  );
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('says when nothing matches', async () => {
  const api = vi.fn((call: ApiCall) =>
    call.path === 'tasks' ? apiError(403) : { data: [], meta: { total: 0 } },
  );
  await renderSupport(search, { route: '/', grants, api });
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: copy.label }));
  const dialog = await screen.findByRole('dialog');
  await user.type(within(dialog).getByRole('combobox'), 'zzz');
  expect(
    await within(dialog).findByText(copy.noResults.replace('{{q}}', 'zzz')),
  ).toBeTruthy();
});
