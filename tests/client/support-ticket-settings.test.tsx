import type { ApiCall } from '@nocobase/app-testing/client';
import { describeLifecycle } from '@nocobase/lifecycle';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  dragSecondBeforeFirst,
  visibleOrder,
} from '../helpers/list-reorder.js';
import enUS from '../../client/locales/en-US.js';
import TagsPage from '../../client/pages/support/tags/index.js';
import NewTagPage from '../../client/pages/support/tags/new.js';
import WorkflowDefinitionPage from '../../client/pages/support/workflows/definition.js';
import WorkflowsPage from '../../client/pages/support/workflows/index.js';
import {
  DefinitionRedirect,
  DefinitionsRedirect,
  ExecutionsRedirect,
} from '../../client/pages/support/workflows/legacy.js';
import {
  FLOW_TONES,
  ticketFlowRoutes,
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
  substatus('s-new', 'new', 'open', 0, { isDefault: true }),
  substatus('s-progress', 'inProgress', 'open', 1),
  substatus('s-wait', 'waitingCustomer', 'paused', 0, { isDefault: true }),
  substatus('s-sched', 'scheduled', 'paused', 1, { needsPausedUntil: true }),
  substatus('s-resolved', 'resolved', 'done', 0, { isDefault: true }),
];
const admin: Grants = {
  'settings:support.tags': ['read', 'update'],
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
let workflowUpdate = false;
let waitingEnabled = true;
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
              { name: 'pause', from: ['open'], to: ['paused'] },
              { name: 'resume', from: ['paused'], to: ['open'] },
              { name: 'wake', from: ['paused'], to: ['open'] },
              { name: 'customerReplied', from: ['paused'], to: ['open'] },
              { name: 'complete', from: ['open', 'paused'], to: ['done'] },
              {
                name: 'customerResolved',
                from: ['open', 'paused'],
                to: ['done'],
              },
              { name: 'reopen', from: ['done'], to: ['open'] },
              { name: 'autoClose', from: ['paused'], to: ['done'] },
              { name: 'taskReturned', from: ['open'], to: ['open'] },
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
              waitingCustomerEnabled: waitingEnabled,
              remindAfterDays: 3,
              closeAfterDays: 9,
            },
          },
          {
            key: 'reopening',
            title: 'Reopening',
            revision: 1,
            values: { reopenWithinDays: 1 },
          },
        ],
        can: { update: workflowUpdate },
      },
    };
  if (
    call.method === 'PUT' &&
    call.path === 'workflows/tickets/parameters/reopening'
  )
    return {
      data: {
        key: 'reopening',
        title: 'Reopening',
        revision: 2,
        values: (call.json as { values: unknown }).values,
      },
    };
  if (call.method === 'GET' && call.path === 'workflows/tickets/executions')
    return { data: [], meta: { page: 1, pageSize: 20, total: 0 } };
  if (call.method === 'GET' && call.path === 'ticketOptions')
    return {
      data: { tags: [], substatuses: { open: [], paused: [], done: [] } },
    };
  return apiError(404, 'NOT_HANDLED');
});

function Pages() {
  return (
    <Routes>
      <Route path='/settings/tags' element={<TagsPage />}>
        <Route path='new' element={<NewTagPage />} />
      </Route>
      <Route path='/settings/workflows' element={<WorkflowsPage />}>
        <Route path='definitions' element={<DefinitionsRedirect />} />
        <Route path='definitions/:lifecycle' element={<DefinitionRedirect />} />
        <Route path='executions' element={<ExecutionsRedirect />} />
        <Route path=':lifecycle' element={<WorkflowDefinitionPage />} />
      </Route>
    </Routes>
  );
}

function render(route: string, grants: Grants = admin) {
  return renderSupport(<Pages />, { route, grants, api });
}

beforeEach(() => {
  api.mockClear();
  workflowUpdate = false;
  waitingEnabled = true;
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

  it('says a name past twenty characters is too long, sending nothing', async () => {
    await render('/settings/tags');

    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tags.fields.name }),
    );
    const input = screen.getByRole('textbox', { name: enUS.tags.fields.name });
    await userEvent.clear(input);
    // Twenty-one letters: one past the limit, so the counter shows.
    await userEvent.type(input, 'Twentyonelettersabcde');
    expect(screen.getByText('21 / 20')).toBeInTheDocument();
    await userEvent.type(input, '{Enter}');
    expect(
      await screen.findByText(
        enUS.support.nameTooLong.replace('{{max}}', '20'),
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

  it('restores the server order after a rejected drop and does not save a cancelled drag', async () => {
    tags = [tag, second];
    reorderTags = vi.fn(() => apiError(500));
    const page = await render('/settings/tags');
    const transfer = await dragSecondBeforeFirst(true);
    expect(transfer).toHaveBeenCalledWith(
      'application/x-nocosupport-tag',
      second.id,
    );
    expect(reorderTags).not.toHaveBeenCalled();
    const original = visibleOrder();
    expect(original[0]).toContain(tag.name);
    await dragSecondBeforeFirst();
    await waitFor(() =>
      expect(page.toasts()).toContainEqual(
        expect.objectContaining({ title: enUS.tags.reorder.unknown }),
      ),
    );
    expect(reorderTags).toHaveBeenCalledTimes(1);
    expect(
      api.mock.calls.filter(
        ([call]) => call.path === 'tags' && call.method === 'GET',
      ),
    ).toHaveLength(2);
    expect(visibleOrder()).toEqual(original);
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
    // Within its limit the name shows no counter: one shows only past it.
    expect(within(dialog).queryByText(/ \/ 20$/u)).not.toBeInTheDocument();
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

  it('shows a failed save once above the fields, keeping the dialog and its input, and saves on retry', async () => {
    postTag = () => apiError(400);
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
    await userEvent.type(name, 'Billing');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    const failures = await within(dialog).findAllByText(
      enUS.supportEdit.saveFailed,
    );
    expect(failures).toHaveLength(1);
    // Above the first field, not after the last one.
    expect(
      failures[0]!.compareDocumentPosition(name) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(dialog).toBeInTheDocument();
    expect(name).toHaveValue('Billing');

    postTag = (call) => ({
      data: { ...tag, ...(call.json as object), id: 'tag-2', version: 1 },
    });
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: enUS.tags.newTitle }),
      ).not.toBeInTheDocument(),
    );
  });
});

describe('the ticket flow diagram', () => {
  const lines = (parameters: Readonly<Record<string, unknown>> = {}) =>
    Object.fromEntries(
      ticketFlowRoutes(parameters).map((route) => [
        route.transition,
        `${route.from.join('+')}>${route.to}`,
      ]),
    );

  it('joins the statuses each automatic change really joins', () => {
    expect(lines()).toEqual({
      customerReplied: 'waitingCustomer+scheduled>open',
      wake: 'scheduled>open',
      reopen: 'resolved+closed>open',
      autoClose: 'waitingCustomer>closed',
      customerResolved: 'open+waitingCustomer+scheduled>resolved',
    });
  });

  it('drops the line of a preset switched off', () => {
    expect(lines({ waitingCustomerEnabled: false }).autoClose).toBeUndefined();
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
    await render('/settings/workflows/tickets');
    const { flow } = enUS.workflows.tickets;
    const { substatus } = enUS.tickets;
    const list = await screen.findByRole('list', { name: flow.routesLabel });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      `${substatus.waitingCustomer}, ${substatus.scheduled} to ${substatus.open}: ${flow.customerReplied}`,
      `${substatus.scheduled} to ${substatus.open}: ${flow.wake}`,
      `${substatus.resolved}, ${substatus.closed} to ${substatus.open}: Customer replies within 1 day`,
      `${substatus.waitingCustomer} to ${substatus.closed}: After 9 days`,
      `${substatus.open}, ${substatus.waitingCustomer}, ${substatus.scheduled} to ${substatus.resolved}: ${flow.customerResolved}`,
    ]);
    const diagram = screen.getByRole('group', {
      name: enUS.workflows.diagramLabel,
    });
    expect(within(diagram).getByText(substatus.closed)).toBeInTheDocument();
    expect(screen.getByText(flow.legend.manual)).toBeInTheDocument();
    expect(
      await screen.findByRole('button', {
        name: enUS.workflows.params.rulesLink,
      }),
    ).toHaveAttribute('href', '/settings/assignment-rules');
    // This fixture's reader may not update, so a chip is words and nothing links to parameters.
    expect(
      screen.queryByRole('button', {
        name: enUS.workflows.params.nodeLinks.waitingCustomer,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(diagram).queryByRole('button', { name: /After 9 days/u }),
    ).not.toBeInTheDocument();
  });

  it("opens a line's settings over the diagram, asks before losing them, and closes once saved", async () => {
    workflowUpdate = true;
    const user = userEvent.setup();
    await render('/settings/workflows/tickets');
    const { params } = enUS.workflows;
    await user.click(
      await screen.findByRole('button', {
        name: /Customer replies within 1 day/u,
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: params.groups.reopening,
    });
    expect(
      screen.queryByRole('region', { name: enUS.workflows.parameters }),
    ).not.toBeInTheDocument();
    const days = within(dialog).getByLabelText(params.reopenWithinDays);
    await user.clear(days);
    await user.type(days, '14');
    await user.keyboard('{Escape}');
    await user.click(
      await screen.findByRole('button', { name: enUS.supportEdit.keepEditing }),
    );
    expect(days).toHaveValue('14');
    await user.click(
      within(dialog).getByRole('button', { name: enUS.actions.save }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: params.groups.reopening }),
      ).not.toBeInTheDocument(),
    );
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'PUT',
        path: 'workflows/tickets/parameters/reopening',
        json: expect.objectContaining({
          revision: 1,
          values: { reopenWithinDays: 14 },
        }),
      }),
    );
  });

  it('opens the group its address names, read-only for who may not update', async () => {
    await render('/settings/workflows/tickets#reopening');
    const { params } = enUS.workflows;
    const dialog = await screen.findByRole('dialog', {
      name: params.groups.reopening,
    });
    expect(
      within(dialog).getByLabelText(params.reopenWithinDays),
    ).toBeDisabled();
    expect(
      within(dialog).queryByRole('button', { name: enUS.actions.save }),
    ).not.toBeInTheDocument();
  });

  it('keeps a way to the waiting settings once their line is switched off', async () => {
    workflowUpdate = true;
    waitingEnabled = false;
    const user = userEvent.setup();
    await render('/settings/workflows/tickets');
    const { params } = enUS.workflows;
    await user.click(
      await screen.findByRole('button', {
        name: params.nodeLinks.waitingCustomer,
      }),
    );
    expect(
      await screen.findByRole('dialog', {
        name: params.groups.waitingCustomer,
      }),
    ).toBeInTheDocument();
  });
});

describe('workflow management', () => {
  it('is one page listing the workflows, each opening its own page', async () => {
    await render('/settings/workflows');

    expect(
      await screen.findByRole('link', { name: enUS.workflows.tickets.title }),
    ).toHaveAttribute('href', '/settings/workflows/tickets');
    // No tabs: a workflow's executions are on its own page.
    expect(
      screen.queryByRole('button', { name: enUS.workflows.tabs.executions }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('12 executions')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/settings/workflows',
    );
    // The whole row opens it, not its title alone.
    await userEvent.click(screen.getByText('12 executions'));
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/settings/workflows/tickets',
      ),
    );
  });

  it('sends the old tab addresses to the one page', async () => {
    await render('/settings/workflows/definitions');
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/settings\/workflows$/u,
      ),
    );
  });

  it("shows a workflow's executions under its diagram, and says when it has none", async () => {
    await render('/settings/workflows/executions');
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/settings/workflows/tickets',
      ),
    );
    expect(await screen.findByText(/No executions yet/u)).toBeInTheDocument();
  });

  it('filters the executions by status through the Filters menu, with no text search', async () => {
    await render('/settings/workflows/tickets');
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
