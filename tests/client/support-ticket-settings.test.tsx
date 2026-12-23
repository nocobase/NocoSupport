import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  dragSecondBeforeFirst,
  visibleOrder,
} from '../helpers/list-reorder.js';
import enUS from '../../client/locales/en-US.js';
import TagsPage from '../../client/pages/support/tags/index.js';
import NewTagPage from '../../client/pages/support/tags/new.js';
import TicketRulesPage from '../../client/pages/support/workflows/index.js';
import LegacyWorkflowsRedirect from '../../client/pages/support/workflows/legacy.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

// The tickets feature's settings pages: the tag dictionary, the sub-statuses of each status and Ticket
// rules, against server/routes/support/ticket-settings.ts and workflows.ts.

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
  'resource:support.tags': ['read', 'update'],
  'resource:support.workflows': ['read', 'update'],
  'resource:support.assignmentRules': ['read'],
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
/** The revision the reopening group is saved against; another than the one read answers a conflict. */
let reopeningRevision = 1;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'tags') return { data: tags };
  if (call.method === 'POST' && call.path === 'tags/reorder')
    return reorderTags(call);
  if (call.method === 'PATCH' && call.path === 'tags/tag-1')
    return patchTag(call);
  if (call.method === 'POST' && call.path === 'tags') return postTag(call);
  if (call.method === 'GET' && call.path === 'ticketSubstatuses')
    return { data: substatuses };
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
    call.path === 'workflows/tickets/parameters/waitingCustomer'
  )
    return {
      data: {
        key: 'waitingCustomer',
        title: 'Waiting for the customer',
        revision: 2,
        values: (call.json as { values: unknown }).values,
      },
    };
  if (
    call.method === 'PUT' &&
    call.path === 'workflows/tickets/parameters/reopening'
  ) {
    if ((call.json as { revision: number }).revision !== reopeningRevision)
      return apiError(409, 'CONFIGURATION_CONFLICT', {
        metadata: {
          current: {
            key: 'reopening',
            title: 'Reopening',
            revision: reopeningRevision,
            values: { reopenWithinDays: 1 },
          },
        },
      });
    return {
      data: {
        key: 'reopening',
        title: 'Reopening',
        revision: 2,
        values: (call.json as { values: unknown }).values,
      },
    };
  }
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
      <Route
        path='/settings/ticket-rules'
        element={
          <>
            <Link to='/settings/tags'>Elsewhere</Link>
            <TicketRulesPage />
          </>
        }
      />
      <Route
        path='/settings/workflows/*'
        element={<LegacyWorkflowsRedirect />}
      />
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
  reopeningRevision = 1;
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
    await render('/settings/tags', { 'resource:support.tags': ['read'] });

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

describe('ticket rules', () => {
  it('saves a setting in place, and asks before leaving it unsaved', async () => {
    workflowUpdate = true;
    const user = userEvent.setup();
    await render('/settings/ticket-rules');
    const { params } = enUS.workflows;
    const card = await screen.findByRole('region', {
      name: params.groups.reopening,
    });
    const days = within(card).getByLabelText(params.reopenWithinDays);
    const save = screen.getByRole('button', { name: enUS.actions.save });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await user.clear(days);
    await user.type(days, '14');
    await user.click(screen.getByRole('link', { name: 'Elsewhere' }));
    await user.click(
      await screen.findByRole('button', { name: enUS.supportEdit.keepEditing }),
    );
    expect(days).toHaveValue('14');
    await user.click(save);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PUT',
          path: 'workflows/tickets/parameters/reopening',
          json: expect.objectContaining({
            revision: 1,
            values: { reopenWithinDays: 14 },
          }),
        }),
      ),
    );
    await waitFor(() => expect(save).toHaveAttribute('aria-disabled', 'true'));
    expect(days).toHaveValue('14');
  });

  it("saves over another group's save, which moved their shared revision but nothing here", async () => {
    workflowUpdate = true;
    reopeningRevision = 5;
    const user = userEvent.setup();
    await render('/settings/ticket-rules');
    const { params } = enUS.workflows;
    const days = await screen.findByLabelText(params.reopenWithinDays);
    await user.clear(days);
    await user.type(days, '14{Enter}');
    await waitFor(() =>
      expect(
        api.mock.calls
          .map(([call]) => call)
          .filter((call) => call.method === 'PUT')
          .map((call) => (call.json as { revision: number }).revision),
      ).toEqual([1, 5]),
    );
    expect(screen.queryByText(params.conflict)).not.toBeInTheDocument();
  });

  it('saves both groups with one Save, the second at the revision the first made, and nothing while one is wrong', async () => {
    workflowUpdate = true;
    reopeningRevision = 2;
    const user = userEvent.setup();
    await render('/settings/ticket-rules');
    const { params } = enUS.workflows;
    const close = await screen.findByLabelText(params.closeAfterDays);
    const days = screen.getByLabelText(params.reopenWithinDays);
    const puts = () =>
      api.mock.calls
        .map(([call]) => call)
        .filter((call) => call.method === 'PUT')
        .map((call) => [
          call.path.split('/').at(-1),
          (call.json as { revision: number }).revision,
        ]);
    await user.clear(close);
    await user.type(close, '12');
    await user.clear(days);
    await user.type(days, '0');
    const save = screen.getByRole('button', { name: enUS.actions.save });
    await user.click(save);
    expect(days).toHaveFocus();
    expect(puts()).toEqual([]);
    await user.clear(days);
    await user.type(days, '14');
    await user.click(save);
    await waitFor(() =>
      expect(puts()).toEqual([
        ['waitingCustomer', 1],
        ['reopening', 2],
      ]),
    );
  });

  it('shows the settings read-only to who may not update', async () => {
    await render('/settings/ticket-rules#reopening');
    const { params } = enUS.workflows;
    const card = await screen.findByRole('region', {
      name: params.groups.reopening,
    });
    expect(within(card).getByLabelText(params.reopenWithinDays)).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: enUS.actions.save }),
    ).not.toBeInTheDocument();
    expect(
      within(card).getByRole('heading', { name: params.groups.reopening }),
    ).toHaveFocus();
  });

  it("sends Workflow management's old addresses to it, at the settings they name", async () => {
    workflowUpdate = true;
    await render('/settings/workflows/definitions/tickets#reopening');
    expect(
      await screen.findByLabelText(enUS.workflows.params.reopenWithinDays),
    ).toHaveFocus();
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/settings/ticket-rules',
    );
  });
});
