import type { ApiCall } from '@nocobase/app-testing/client';
import { describeLifecycle } from '@nocobase/lifecycle';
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
  FLOW_TONES,
  ticketFlowColumns,
  ticketFlowRoutes,
  type FlowStatus,
} from '../../client/pages/support/workflows/ticket-flow.js';
import { ticketLifecycle } from '../../server/lifecycles/tickets.js';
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
  'settings:support.assignmentRules': ['read'],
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
        description: {
          description: {
            stateInfo: [],
            transitions: [
              { name: 'pause', from: ['pending'], to: ['paused'] },
              { name: 'resume', from: ['paused'], to: ['pending'] },
              { name: 'wake', from: ['paused'], to: ['pending'] },
              { name: 'customerReplied', from: ['paused'], to: ['pending'] },
              { name: 'complete', from: ['pending', 'paused'], to: ['done'] },
              {
                name: 'customerResolved',
                from: ['pending', 'paused'],
                to: ['done'],
              },
              { name: 'reopen', from: ['done'], to: ['pending'] },
              { name: 'autoClose', from: ['paused'], to: ['done'] },
              { name: 'taskReturned', from: ['pending'], to: ['pending'] },
              {
                name: 'changePausedSubstatus',
                from: ['paused'],
                to: ['paused'],
              },
            ],
          },
        },
        parameterGroups: [
          {
            key: 'waitingCustomer',
            title: 'Waiting for the customer',
            revision: 1,
            values: {
              waitingCustomerEnabled: true,
              remindAfterDays: 3,
              closeAfterDays: 9,
            },
          },
          {
            key: 'taskReturn',
            title: 'Back to the owner',
            revision: 1,
            values: { taskReturnEnabled: true },
          },
          {
            key: 'reopening',
            title: 'Reopening',
            revision: 1,
            values: { reopenWithinDays: 1 },
          },
        ],
        substatuses: [
          { status: 'pending', key: 'new', name: null, isDefault: true },
          {
            status: 'pending',
            key: 'inProgress',
            name: null,
            isDefault: false,
          },
          {
            status: 'pending',
            key: 'waitingInternal',
            name: null,
            isDefault: false,
          },
          {
            status: 'paused',
            key: 'waitingCustomer',
            name: 'With the client',
            isDefault: true,
          },
          { status: 'paused', key: 'scheduled', name: null, isDefault: false },
          { status: 'done', key: 'resolved', name: null, isDefault: true },
          { status: 'done', key: 'closed', name: null, isDefault: false },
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
  const statuses: readonly FlowStatus[] = [
    { status: 'pending', key: 'new', name: null, isDefault: true },
    { status: 'pending', key: 'inProgress', name: null, isDefault: false },
    { status: 'pending', key: 'waitingInternal', name: null, isDefault: false },
    { status: 'pending', key: 'ownPending', name: 'Own', isDefault: false },
    { status: 'paused', key: 'waitingCustomer', name: null, isDefault: true },
    { status: 'paused', key: 'scheduled', name: null, isDefault: false },
    { status: 'done', key: 'resolved', name: null, isDefault: true },
    { status: 'done', key: 'closed', name: null, isDefault: false },
    { status: 'done', key: 'ownDone', name: 'Own done', isDefault: false },
  ];
  const lines = (
    list: readonly FlowStatus[],
    parameters: Readonly<Record<string, unknown>> = {},
  ) =>
    Object.fromEntries(
      ticketFlowRoutes(list, parameters).map((route) => [
        route.transition,
        [
          ...route.fromGroups,
          ...route.fromStatuses.map((status) => status.key),
        ].join('+') + `>${route.to.key}`,
      ]),
    );

  it('joins the statuses each automatic change really joins', () => {
    expect(lines(statuses)).toEqual({
      customerReplied: 'paused>inProgress',
      wake: 'scheduled>inProgress',
      taskReturned: 'waitingInternal>inProgress',
      // Any finished status but closed: the portal takes no message on a closed ticket.
      reopen: 'ownDone+resolved>inProgress',
      autoClose: 'waitingCustomer>closed',
      customerResolved: 'pending+paused>resolved',
    });
  });

  it('follows the default statuses, disabled statuses and switched-off presets', () => {
    const without = (...keys: string[]) =>
      statuses.filter((status) => !keys.includes(status.key));
    expect(lines(without('inProgress')).customerReplied).toBe('paused>new');
    expect(lines(without('closed')).autoClose).toBe('waitingCustomer>resolved');
    expect(lines(without('inProgress')).taskReturned).toBe(
      'waitingInternal>new',
    );
    expect(lines(without('scheduled')).wake).toBeUndefined();

    const off = lines(statuses, {
      waitingCustomerEnabled: false,
      taskReturnEnabled: false,
    });
    expect(off.autoClose).toBeUndefined();
    expect(off.taskReturned).toBeUndefined();
    expect(off.customerReplied).toBe('paused>inProgress');
  });

  it('places the statuses the lines arrive at where no other status is in the way', () => {
    const columns = ticketFlowColumns([
      ...statuses,
      { status: 'paused', key: 'ownPaused', name: 'Own', isDefault: false },
    ]);
    expect(columns.pending.map((status) => status.key)).toEqual([
      'new',
      'inProgress',
      'waitingInternal',
      'ownPending',
    ]);
    expect(columns.paused.map((status) => status.key)).toEqual([
      'waitingCustomer',
      'ownPaused',
      'scheduled',
    ]);
    expect(columns.done.map((status) => status.key)).toEqual([
      'closed',
      'ownDone',
      'resolved',
    ]);
  });

  it('draws every transition only server code fires', () => {
    const drawn = Object.keys(FLOW_TONES);
    for (const transition of describeLifecycle(ticketLifecycle).transitions) {
      if (!transition.manual) expect(drawn).toContain(transition.name);
    }
    // The one a person fires too: a customer's reply fires it as well (`server/routes/support/portal.ts`).
    expect(drawn).toContain('reopen');
  });

  it('shows the statuses by their names, the lines with the live days, and how to reach their settings', async () => {
    await render('/settings/workflows/definitions/tickets');
    const { flow } = enUS.workflows.tickets;
    const { substatus } = enUS.tickets;
    const list = await screen.findByRole('list', { name: flow.routesLabel });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      `${enUS.tickets.status.paused} to ${substatus.inProgress}: ${flow.customerReplied}`,
      `${substatus.scheduled} to ${substatus.inProgress}: ${flow.wake}`,
      `${substatus.waitingInternal} to ${substatus.inProgress}: ${flow.taskReturned}`,
      `${substatus.resolved} to ${substatus.inProgress}: Customer replies within 1 day`,
      `With the client to ${substatus.closed}: After 9 days`,
      `${enUS.tickets.status.pending}, ${enUS.tickets.status.paused} to ${substatus.resolved}: ${flow.customerResolved}`,
    ]);
    const diagram = screen.getByRole('group', {
      name: enUS.workflows.diagramLabel,
    });
    expect(within(diagram).getByText('With the client')).toBeInTheDocument();
    expect(within(diagram).getByText(substatus.closed)).toBeInTheDocument();
    expect(screen.getByText(flow.legend.manual)).toBeInTheDocument();
    expect(
      await within(diagram).findByRole('button', {
        name: enUS.workflows.params.rulesLink,
      }),
    ).toHaveAttribute('href', '/settings/assignment-rules');
    // This fixture's reader may not update, so a chip is words and no frame links to parameters.
    expect(
      within(diagram).queryByRole('button', {
        name: enUS.workflows.params.nodeLinks.reopening,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(diagram).queryByRole('button', {
        name: /After 9 days/u,
      }),
    ).not.toBeInTheDocument();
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
      await screen.findByText(enUS.listFeedback.noResults),
    ).toBeInTheDocument();
    expect(
      api.mock.calls.some(([call]) => Reflect.has(call.query ?? {}, 'q')),
    ).toBe(false);
  });
});
