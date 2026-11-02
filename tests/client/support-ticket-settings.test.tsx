import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import TagDialogPage from '../../client/pages/support/tags/dialog.js';
import TagsPage from '../../client/pages/support/tags/index.js';
import SubstatusDialogPage from '../../client/pages/support/ticket-statuses/dialog.js';
import TicketStatusesPage from '../../client/pages/support/ticket-statuses/index.js';
import WorkflowDefinitionsPage from '../../client/pages/support/workflows/definitions.js';
import WorkflowExecutionsPage from '../../client/pages/support/workflows/executions.js';
import WorkflowsPage from '../../client/pages/support/workflows/index.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

// The tickets feature's settings pages: the tag dictionary, the sub-statuses of each status and Workflow
// management, against server/routes/support/ticket-settings.ts and workflows.ts.

const tag = {
  id: 'tag-1',
  name: 'Outage',
  color: 'red',
  description: 'Something is down',
  sort: 0,
  enabled: true,
  ticketCount: 3,
  updatedAt: '2026-10-29T08:00:00.000Z',
  version: 2,
};
const substatus = (
  id: string,
  key: string,
  status: string,
  sort: number,
  extra: Record<string, unknown> = {},
) => ({
  id,
  key,
  name: null,
  status,
  builtIn: true,
  isDefault: false,
  needsPausedUntil: false,
  sort,
  enabled: true,
  ticketCount: 0,
  updatedAt: '2026-10-29T08:00:00.000Z',
  version: 1,
  ...extra,
});
const substatuses = [
  substatus('s-new', 'new', 'pending', 0, { isDefault: true }),
  substatus('s-progress', 'inProgress', 'pending', 1),
  substatus('s-wait', 'waitingCustomer', 'paused', 0, { isDefault: true }),
  substatus('s-sched', 'scheduled', 'paused', 1, { needsPausedUntil: true }),
  substatus('s-resolved', 'resolved', 'done', 0, { isDefault: true }),
];
const admin: Grants = {
  'settings:support.tags': ['read', 'update'],
  'settings:support.ticketStatuses': ['read', 'update'],
  'settings:support.workflows': ['read', 'update'],
};

let patchTag: (call: ApiCall) => unknown;
let postTag: (call: ApiCall) => unknown;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'tags') return { data: [tag] };
  if (call.method === 'PATCH' && call.path === 'tags/tag-1')
    return patchTag(call);
  if (call.method === 'POST' && call.path === 'tags') return postTag(call);
  if (call.method === 'GET' && call.path === 'ticketSubstatuses')
    return { data: substatuses };
  if (call.method === 'GET' && call.path === 'workflows')
    return {
      data: [
        {
          name: 'tickets',
          title: 'Tickets',
          stateCount: 3,
          transitionCount: 9,
          executionCount: 12,
          lastActivityAt: '2026-10-29T08:00:00.000Z',
        },
      ],
    };
  if (call.method === 'GET' && call.path === 'workflows/tickets/executions')
    return { data: [], meta: { page: 1, pageSize: 20, total: 0 } };
  if (call.method === 'GET' && call.path === 'ticketOptions')
    return {
      data: { tags: [], substatuses: { pending: [], paused: [], done: [] } },
    };
  return apiError(404, 'NOT_HANDLED');
});

function Pages() {
  return (
    <Routes>
      <Route path='/settings/tags' element={<TagsPage />}>
        <Route path='new' element={<TagDialogPage />} />
        <Route path=':tagId/edit' element={<TagDialogPage />} />
      </Route>
      <Route path='/settings/ticket-statuses' element={<TicketStatusesPage />}>
        <Route path=':status/new' element={<SubstatusDialogPage />} />
        <Route path=':substatusId/edit' element={<SubstatusDialogPage />} />
      </Route>
      <Route path='/settings/workflows' element={<WorkflowsPage />}>
        <Route path='definitions' element={<WorkflowDefinitionsPage />} />
        <Route path='executions' element={<WorkflowExecutionsPage />} />
      </Route>
    </Routes>
  );
}

function render(route: string, grants: Grants = admin) {
  return renderSupport(<Pages />, { route, grants, api });
}

beforeEach(() => {
  api.mockClear();
  patchTag = (call) => ({
    data: { ...tag, ...(call.json as object), version: 3 },
  });
  postTag = () => apiError(500);
});

describe('tags', () => {
  it('lists the tags with their name as the edit link, keeping the search', async () => {
    await render('/settings/tags?q=out');

    expect(await screen.findByRole('link', { name: tag.name })).toHaveAttribute(
      'href',
      '/settings/tags/tag-1/edit?q=out',
    );
  });

  it('switches a tag off at once and says so', async () => {
    const view = await render('/settings/tags');

    await userEvent.click(
      await screen.findByRole('switch', { name: enUS.tags.fields.enabled }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'tags/tag-1',
          json: { version: 2, enabled: false },
        }),
      ),
    );
    await waitFor(() =>
      expect(view.toasts()).toEqual([
        expect.objectContaining({ title: 'Disabled tag "Outage"' }),
      ]),
    );
  });

  it('reads as text, without controls, for who may only read', async () => {
    await render('/settings/tags', { 'settings:support.tags': ['read'] });

    expect(await screen.findByText(tag.name)).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: tag.name }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.getByText(enUS.tags.readOnly)).toBeInTheDocument();
  });

  it('puts a taken name under the name field', async () => {
    postTag = () => apiError(409, 'TAG_NAME_TAKEN');
    await render('/settings/tags/new');

    const dialog = await screen.findByRole('dialog', {
      name: enUS.tags.newTitle,
    });
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: /Name/u }),
      'Outage',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    expect(
      await within(dialog).findByText(enUS.tags.form.nameTaken),
    ).toBeInTheDocument();
  });
});

describe('ticket statuses', () => {
  it('shows one card per status, the default switch locked', async () => {
    await render('/settings/ticket-statuses');

    for (const title of [
      enUS.ticketStatuses.cards.pending,
      enUS.ticketStatuses.cards.paused,
      enUS.ticketStatuses.cards.done,
    ])
      expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getAllByText(enUS.tickets.substatus.new).length).toBe(1);
    const switches = screen.getAllByRole('switch', {
      name: enUS.ticketStatuses.fields.enabled,
    });
    // New, Waiting on customer and Resolved are defaults: their switches cannot be turned off.
    expect(
      switches.filter((item) => item.hasAttribute('data-disabled')),
    ).toHaveLength(3);
  });

  it('offers no Move up on the first row, and no Set as default for a timed sub-status', async () => {
    await render('/settings/ticket-statuses');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Actions for New' }),
    );
    expect(
      await screen.findByRole('menuitem', {
        name: enUS.ticketStatuses.moveDown,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: enUS.ticketStatuses.moveUp }),
    ).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(
      screen.getByRole('button', { name: 'Actions for Scheduled' }),
    );
    expect(
      await screen.findByRole('menuitem', { name: enUS.ticketStatuses.moveUp }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: enUS.ticketStatuses.setDefault }),
    ).not.toBeInTheDocument();
  });
});

describe('workflow management', () => {
  it('opens on 预置流程, and the definitions list the ticket workflow', async () => {
    await render('/settings/workflows');

    // Presets is the first tab and the default (preset workflows design §1 W1).
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/settings/workflows/presets',
      ),
    );
  });

  it('lists the ticket workflow under 流程定义', async () => {
    await render('/settings/workflows/definitions');

    expect(
      await screen.findByRole('link', { name: enUS.workflows.tickets.title }),
    ).toHaveAttribute('href', '/settings/workflows/definitions/tickets');
    expect(screen.getByRole('link', { name: '12 executions' })).toHaveAttribute(
      'href',
      '/settings/workflows/executions',
    );
  });

  it('says when no ticket has run the workflow yet', async () => {
    await render('/settings/workflows/executions');

    expect(await screen.findByText(/No executions yet/u)).toBeInTheDocument();
  });

  it('filters the executions by status through the Filters menu, with no text search', async () => {
    await render('/settings/workflows/executions');
    expect(await screen.findByText(/No executions yet/u)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.workflows.executions.filters.state,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.tickets.status.done,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'workflows/tickets/executions',
          query: expect.objectContaining({ status: 'done' }),
        }),
      ),
    );
    expect(
      await screen.findByText(enUS.workflows.executions.noResults),
    ).toBeInTheDocument();
    expect(
      api.mock.calls.some(([call]) => Reflect.has(call.query ?? {}, 'q')),
    ).toBe(false);
  });
});
