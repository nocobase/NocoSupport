import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import TagsPage from '../../client/pages/support/tags/index.js';
import NewTagPage from '../../client/pages/support/tags/new.js';
import SubstatusDialogPage from '../../client/pages/support/ticket-statuses/dialog.js';
import TicketStatusesPage from '../../client/pages/support/ticket-statuses/index.js';
import WorkflowDefinitionPage from '../../client/pages/support/workflows/definition.js';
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

const second = {
  ...tag,
  id: 'tag-2',
  name: 'Billing',
  color: 'green',
  sort: 10,
  version: 5,
};
let tags: (typeof tag)[] = [tag];
let reorderTags: (call: ApiCall) => unknown;
let patchTag: (call: ApiCall) => unknown;
let postTag: (call: ApiCall) => unknown;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'tags') return { data: tags };
  if (call.method === 'POST' && call.path === 'tags/reorder')
    return reorderTags(call);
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
  if (call.method === 'GET' && call.path === 'workflows/tickets')
    return {
      data: {
        name: 'tickets',
        title: 'Ticket handling',
        description: { description: { stateInfo: [], transitions: [] } },
        parameterGroups: [],
        substatuses: [
          { status: 'paused', key: 'waitingCustomer', name: 'With the client' },
          { status: 'paused', key: 'scheduled', name: null },
        ],
        can: { update: false },
      },
    };
  if (call.method === 'GET' && call.path === 'workflows/tickets/executions')
    return { data: [], meta: { page: 1, pageSize: 20, total: 0 } };
  if (call.method === 'GET' && call.path === 'ticketOptions')
    return {
      data: { tags: [], substatuses: { pending: [], paused: [], done: [] } },
    };
  return apiError(404, 'NOT_HANDLED');
});

// The real diagram needs a browser's layout; this draws what the page tells it to show about each state and transition.
vi.mock('#components/lifecycle-diagram', () => ({
  LifecycleDiagram: ({
    nodeDescription,
    transitionLabel,
  }: {
    nodeDescription: (node: { id: string }) => string | undefined;
    transitionLabel: (transition: { name: string }) => string;
  }) => (
    <>
      {['paused', 'done'].map((id) => (
        <div key={id} data-testid={`node-${id}`}>
          {nodeDescription({ id })}
        </div>
      ))}
      {['autoClose', 'wake', 'taskReturned'].map((name) => (
        <div key={name} data-testid={`edge-${name}`}>
          {transitionLabel({ name })}
        </div>
      ))}
    </>
  ),
}));

function Pages() {
  return (
    <Routes>
      <Route path='/settings/tags' element={<TagsPage />}>
        <Route path='new' element={<NewTagPage />} />
      </Route>
      <Route path='/settings/ticket-statuses' element={<TicketStatusesPage />}>
        <Route path=':status/new' element={<SubstatusDialogPage />} />
        <Route path=':substatusId/edit' element={<SubstatusDialogPage />} />
      </Route>
      <Route
        path='/settings/workflows/definitions/:lifecycle'
        element={<WorkflowDefinitionPage />}
      />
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
  tags = [tag];
  reorderTags = () => ({ data: tags });
});

describe('tags', () => {
  it('renames a tag in place, with Enter', async () => {
    await render('/settings/tags');

    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tags.fields.name }),
    );
    const input = screen.getByRole('textbox', { name: enUS.tags.fields.name });
    await userEvent.clear(input);
    await userEvent.type(input, 'Incident{Enter}');
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'tags/tag-1',
          json: { version: 2, name: 'Incident' },
        }),
      ),
    );
  });

  it('says a name past ten characters is too long, a letter counting a half, sending nothing', async () => {
    await render('/settings/tags');

    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tags.fields.name }),
    );
    const input = screen.getByRole('textbox', { name: enUS.tags.fields.name });
    await userEvent.clear(input);
    // Twenty-one letters: ten and a half characters' width.
    await userEvent.type(input, 'Twentyonelettersabcde{Enter}');
    expect(
      await screen.findByText(
        enUS.support.nameTooLong.replace('{{lettersMax}}', '20'),
      ),
    ).toBeInTheDocument();
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: 'PATCH', path: 'tags/tag-1' }),
    );
  });

  it('picks a colour from the dot, saved at once', async () => {
    await render('/settings/tags');

    await userEvent.click(
      await screen.findByRole('button', {
        name: new RegExp(`^${enUS.tags.fields.color}`, 'u'),
      }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tags.colors.blue }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'tags/tag-1',
          json: { version: 2, color: 'blue' },
        }),
      ),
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

  it('saves a colour of one’s own from its code', async () => {
    await render('/settings/tags');

    await userEvent.click(
      await screen.findByRole('button', {
        name: new RegExp(`^${enUS.tags.fields.color}`, 'u'),
      }),
    );
    await userEvent.type(
      await screen.findByRole('textbox', { name: enUS.tags.customColor.code }),
      '#3B82F6',
    );
    await userEvent.click(
      screen.getByRole('button', { name: enUS.tags.customColor.apply }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'tags/tag-1',
          json: { version: 2, color: '#3b82f6' },
        }),
      ),
    );
  });

  it('moves a tag down from its menu, sending the whole list in its new order', async () => {
    tags = [tag, second];
    await render('/settings/tags');

    expect(
      await screen.findByRole('img', {
        name: enUS.tags.reorder.handle.replace('{{name}}', tag.name),
      }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', {
        name: enUS.support.actions.more.replace('{{name}}', tag.name),
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.tags.reorder.moveDown }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'tags/reorder',
          json: {
            order: [
              { id: 'tag-2', version: 5 },
              { id: 'tag-1', version: 2 },
            ],
          },
        }),
      ),
    );
  });

  it('offers no dragging while the list is searched', async () => {
    tags = [tag, second];
    await render('/settings/tags?q=out');

    expect(await screen.findByText(tag.name)).toBeInTheDocument();
    expect(
      screen.queryByRole('img', {
        name: enUS.tags.reorder.handle.replace('{{name}}', tag.name),
      }),
    ).not.toBeInTheDocument();
  });

  it('reads as text, without controls, for who may only read', async () => {
    await render('/settings/tags', { 'settings:support.tags': ['read'] });

    expect(await screen.findByText(tag.name)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: enUS.tags.fields.name }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.getByText(enUS.tags.readOnly)).toBeInTheDocument();
  });

  it('creates a tag in a dialog, with a colour of its own, and puts a taken name under the name', async () => {
    postTag = () => apiError(409, 'TAG_NAME_TAKEN');
    await render('/settings/tags');

    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tags.new }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: enUS.tags.newTitle,
    });
    const name = within(dialog).getByRole('textbox', {
      name: new RegExp(`^${enUS.tags.fields.name}`, 'u'),
    });
    expect(name).toHaveFocus();
    await userEvent.type(name, 'Outage');
    // English counts in letters: six of twenty.
    expect(within(dialog).getByText('6/20')).toBeInTheDocument();
    await userEvent.type(
      within(dialog).getByRole('textbox', {
        name: enUS.tags.customColor.code,
      }),
      '#3B82F6',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    expect(
      await within(dialog).findByText(enUS.tags.form.nameTaken),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        path: 'tags',
        json: {
          name: 'Outage',
          color: '#3b82f6',
          description: null,
          sort: 10,
        },
      }),
    );
  });
});

describe('the ticket flow diagram', () => {
  it('lists each state’s sub-statuses and names the one an automatic transition needs', async () => {
    await render('/settings/workflows/definitions/tickets');

    expect(await screen.findByTestId('node-paused')).toHaveTextContent(
      `With the client · ${enUS.tickets.substatus.scheduled}`,
    );
    expect(screen.getByTestId('node-done')).toBeEmptyDOMElement();
    expect(screen.getByTestId('edge-autoClose')).toHaveTextContent(
      'Automatic (With the client): closed after no reply',
    );
    expect(screen.getByTestId('edge-wake')).toHaveTextContent(
      `Automatic (${enUS.tickets.substatus.scheduled}): resume when due`,
    );
    // A built-in one left out of the list (disabled) keeps its system name.
    expect(screen.getByTestId('edge-taskReturned')).toHaveTextContent(
      `Automatic (${enUS.tickets.substatus.waitingInternal}): resume when the task is done`,
    );
  });
});

describe('ticket statuses', () => {
  it('links to the flow diagram only for who may open it', async () => {
    const view = await render('/settings/ticket-statuses');
    const link = await screen.findByRole('link', {
      name: enUS.ticketStatuses.viewFlow,
    });
    expect(link.getAttribute('href')).toContain(
      '/settings/workflows/definitions/tickets',
    );
    view.unmount();

    const { 'settings:support.workflows': _workflows, ...withoutFlow } = admin;
    await render('/settings/ticket-statuses', withoutFlow);
    await screen.findByText(enUS.ticketStatuses.cards.pending);
    expect(
      screen.queryByRole('link', { name: enUS.ticketStatuses.viewFlow }),
    ).not.toBeInTheDocument();
  });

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
