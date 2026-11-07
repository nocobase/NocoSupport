import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import AssignmentRuleEditorPage from '../../client/pages/support/assignment-rules/editor.js';
import AssignmentRulesPage from '../../client/pages/support/assignment-rules/index.js';
import type { AssignmentRule } from '../../client/pages/support/assignment-rules/types.js';
import { activitySentences } from '../../client/pages/support/tickets/detail/timeline-data.js';
import { ParameterGroupDialog } from '../../client/pages/support/workflows/parameter-dialog.js';
import WorkflowPresetsPage from '../../client/pages/support/workflows/presets.js';
import ReminderSettingsDialog from '../../client/pages/support/workflows/reminders-dialog.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

// The preset workflows (preset workflows design) against the server contract (server/routes/support/presets.ts):
// the Presets overview and its switches, a parameter group's Card, Edit reminder settings, the assignment rules list and editor,
// and the new timeline sentences.

const reminders = {
  serviceExpiringDays: 30,
  slaRemindersEnabled: true,
  taskDueSoonEnabled: true,
  taskDueSoonHours: 24,
};
const waitingValues = {
  waitingCustomerEnabled: true,
  remindAfterDays: 3,
  closeAfterDays: 7,
};
function presets(update = true) {
  const reminderSource = {
    kind: 'setting',
    key: 'reminders',
    version: 2,
    values: reminders,
  };
  return [
    {
      key: 'autoAssignment',
      enabled: true,
      summary: { ruleCount: 3, enabledRuleCount: 2 },
      source: {
        kind: 'setting',
        key: 'assignment',
        version: 1,
        values: { enabled: true },
      },
      can: { update },
    },
    {
      key: 'waitingCustomer',
      enabled: true,
      summary: { remindAfterDays: 3, closeAfterDays: 7 },
      source: {
        kind: 'lifecycleGroup',
        workflow: 'tickets',
        group: 'waitingCustomer',
        revision: 4,
        values: waitingValues,
      },
      can: { update },
    },
    {
      key: 'reopening',
      enabled: null,
      summary: { reopenWithinDays: 7 },
      source: {
        kind: 'lifecycleGroup',
        workflow: 'tickets',
        group: 'reopening',
        revision: 1,
        values: { reopenWithinDays: 7 },
      },
      can: { update },
    },
    {
      key: 'serviceExpiring',
      enabled: null,
      summary: { serviceExpiringDays: 30 },
      source: reminderSource,
      can: { update },
    },
    {
      key: 'slaReminders',
      enabled: true,
      summary: {},
      source: reminderSource,
      can: { update },
    },
    {
      key: 'taskDueSoon',
      enabled: true,
      summary: { taskDueSoonHours: 24 },
      source: reminderSource,
      can: { update },
    },
  ];
}

const rule = (
  id: string,
  name: string,
  extra: Partial<AssignmentRule> = {},
): AssignmentRule => ({
  id,
  name,
  number: 1,
  sort: 10,
  enabled: true,
  serviceIds: [],
  services: [],
  tagIds: [],
  tags: [],
  sources: ['portal'],
  priorities: [],
  timeWindow: null,
  strategy: 'fixed',
  assignees: [{ id: 'u-1', name: 'Wang Fang', enabled: true }],
  updatedAt: '2026-10-30T08:00:00.000Z',
  version: 1,
  ...extra,
});

let presetsAnswer: () => unknown;
let putAnswer: (call: ApiCall) => unknown;
let rulesAnswer: () => unknown;
let ruleWrite: (call: ApiCall) => unknown;

const api = vi.fn((call: ApiCall): unknown => {
  const { method, path } = call;
  if (method === 'GET' && path === 'workflows/presets') return presetsAnswer();
  if (method === 'PUT') return putAnswer(call);
  if (method === 'GET' && path === 'supportSettings/reminders')
    return {
      data: {
        key: 'reminders',
        values: reminders,
        version: 2,
        updatedAt: null,
        updatedBy: null,
      },
    };
  if (method === 'GET' && path === 'supportSettings/assignment')
    return {
      data: {
        key: 'assignment',
        values: { enabled: true },
        version: 1,
        updatedAt: null,
        updatedBy: null,
      },
    };
  if (method === 'GET' && path.startsWith('approvalApproverOptions'))
    return {
      data: [
        { id: 'role:support-agent', type: 'role', name: null, title: 'Agent' },
        { id: 'user:u-1', type: 'user', name: 'Wang', title: null },
      ],
    };
  if (method === 'GET' && path === 'assignmentRules') return rulesAnswer();
  if (path.startsWith('assignmentRules')) return ruleWrite(call);
  if (method === 'GET' && path === 'assignmentCandidates')
    return {
      data: [
        { id: 'u-1', name: 'Wang Fang' },
        { id: 'u-2', name: 'Li Lei' },
      ],
    };
  if (method === 'GET' && path === 'ticketOptions/services')
    return {
      data: [
        { id: 'svc-1', name: 'Premium', enabled: true },
        { id: 'svc-2', name: 'Legacy', enabled: false },
        { id: 'svc-3', name: 'Retired', enabled: false },
      ],
    };
  if (method === 'GET' && path === 'ticketOptions')
    return {
      data: {
        tags: [{ id: 'tag-1', name: 'VIP', color: 'red' }],
        substatuses: { pending: [], paused: [], done: [] },
      },
    };
  return apiError(404, 'NOT_HANDLED');
});

const workflows: Grants = {
  'settings:support.workflows': ['read', 'update'],
  'settings:support.assignmentRules': ['read', 'update'],
};

function Pages() {
  return (
    <Routes>
      <Route
        path='/settings/workflows/presets'
        element={<WorkflowPresetsPage />}
      >
        <Route path='reminders' element={<ReminderSettingsDialog />} />
        <Route path=':lifecycle' element={<p>Definition page</p>} />
      </Route>
      <Route
        path='/settings/assignment-rules'
        element={<AssignmentRulesPage />}
      >
        <Route path='new' element={<AssignmentRuleEditorPage />} />
        <Route path=':ruleId/edit' element={<AssignmentRuleEditorPage />} />
      </Route>
      <Route
        path='/approvers'
        element={
          <ParameterGroupDialog
            workflow='approvals'
            group={{
              key: 'approvers',
              title: 'Approvers',
              revision: 2,
              values: {
                refund: [{ group: 1, type: 'user', referenceId: 'u-1' }],
                discount: [],
                extendService: [],
                outOfScope: [],
                other: [],
              },
            }}
            canUpdate
            onSaved={() => undefined}
            onClose={() => undefined}
          />
        }
      />
      <Route path='/card' element={<Outlet />}>
        <Route
          index
          element={
            <ParameterGroupDialog
              workflow='tickets'
              group={{
                key: 'waitingCustomer',
                title: 'Waiting',
                revision: 4,
                values: waitingValues,
              }}
              canUpdate
              onSaved={() => undefined}
              onClose={() => undefined}
            />
          }
        />
      </Route>
    </Routes>
  );
}

function render(route: string, grants: Grants = workflows) {
  return renderSupport(<Pages />, { route, grants, api });
}

const location = () => screen.getByTestId('location').textContent ?? '';

beforeEach(() => {
  api.mockClear();
  presetsAnswer = () => ({ data: presets() });
  putAnswer = (call) => ({
    data: {
      revision: 5,
      version: 2,
      values: (call.json as { values: unknown }).values,
    },
  });
  rulesAnswer = () => ({
    data: [
      rule('r-1', 'Portal to Wang'),
      rule('r-2', 'Night shift', { number: 2, sort: 20 }),
    ],
  });
  ruleWrite = () => apiError(500);
});

describe('预置流程 overview', () => {
  it('shows each preset with its summary, and its edit way', async () => {
    await render('/settings/workflows/presets');
    expect(
      await screen.findByRole('heading', { name: 'Auto-assignment' }),
    ).toBeVisible();
    expect(
      screen.getByText(
        '2 of 3 rules enabled, checked in order; unmatched tickets stay unassigned',
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        'Remind the owner after 3 days without a reply; close after 7 days',
      ),
    ).toBeVisible();
    expect(
      screen.getByText('Can be reopened within 7 days of being done'),
    ).toBeVisible();
    expect(
      (await screen.findByText('Manage assignment rules')).closest('a'),
    ).toHaveAttribute('href', '/settings/assignment-rules');
    expect(
      screen.getAllByText('Edit parameters')[0]?.closest('a'),
    ).toHaveAttribute(
      'href',
      '/settings/workflows/presets/tickets#waiting-customer',
    );
  });

  it('asks before turning a preset off, keeps it on when cancelled, and saves the whole record when confirmed', async () => {
    const user = userEvent.setup();
    const view = await render('/settings/workflows/presets');
    const toggle = await screen.findByRole('switch', {
      name: 'Auto-assignment',
    });
    await user.click(toggle);
    let dialog = await screen.findByRole('alertdialog', {
      name: 'Turn off "Auto-assignment"?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(toggle).toBeChecked();
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: 'PUT' }),
    );
    await user.click(toggle);
    dialog = await screen.findByRole('alertdialog', {
      name: 'Turn off "Auto-assignment"?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Turn off' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PUT',
          path: 'supportSettings/assignment',
          json: { version: 1, values: { enabled: false } },
        }),
      ),
    );
    await waitFor(() =>
      expect(view.toasts()).toEqual([
        expect.objectContaining({
          type: 'success',
          title: 'Turned off "Auto-assignment"',
        }),
      ]),
    );
  });

  it('saves a lifecycle switch as its complete group, and re-sends once after a 409 when the wish still differs', async () => {
    const user = userEvent.setup();
    let puts = 0;
    putAnswer = (call) => {
      puts += 1;
      return puts === 1
        ? apiError(409, 'CONFIGURATION_CONFLICT', {
            metadata: {
              current: {
                key: 'waitingCustomer',
                title: 'x',
                revision: 6,
                values: { ...waitingValues, remindAfterDays: 4 },
              },
            },
          })
        : {
            data: {
              revision: 7,
              values: (call.json as { values: unknown }).values,
            },
          };
    };
    await render('/settings/workflows/presets');
    await user.click(
      await screen.findByRole('switch', { name: 'Waiting for the customer' }),
    );
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(puts).toBe(2));
    const calls = api.mock.calls
      .map(([call]) => call)
      .filter((call) => call.method === 'PUT');
    expect(calls[0]).toMatchObject({
      path: 'workflows/tickets/parameters/waitingCustomer',
      json: {
        revision: 4,
        values: { ...waitingValues, waitingCustomerEnabled: false },
        requestId: expect.any(String),
      },
    });
    expect(calls[1]).toMatchObject({
      json: {
        revision: 6,
        values: {
          ...waitingValues,
          remindAfterDays: 4,
          waitingCustomerEnabled: false,
        },
      },
    });
  });

  it('keeps a retry when the outcome is unknown, replaying the same request id', async () => {
    const user = userEvent.setup();
    putAnswer = () => apiError(503);
    await render('/settings/workflows/presets');
    await user.click(
      await screen.findByRole('switch', {
        name: 'Waiting for the customer',
      }),
    );
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Turn off',
      }),
    );
    const line = await screen.findAllByText(
      'Couldn\'t confirm that "Waiting for the customer" was changed.',
    );
    expect(line.length).toBeGreaterThan(0);
    putAnswer = (call) => ({
      data: { revision: 1, values: (call.json as { values: unknown }).values },
    });
    const card = screen
      .getByRole('heading', { name: 'Waiting for the customer' })
      .closest('[data-preset]') as HTMLElement;
    await user.click(within(card).getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      const puts = api.mock.calls
        .map(([call]) => call)
        .filter((call) => call.method === 'PUT');
      expect(puts).toHaveLength(2);
      expect((puts[1]?.json as { requestId: string }).requestId).toBe(
        (puts[0]?.json as { requestId: string }).requestId,
      );
    });
  });

  it('says a retried switch saved when its 409 shows the first save landed', async () => {
    const user = userEvent.setup();
    putAnswer = () => apiError(503);
    await render('/settings/workflows/presets');
    await user.click(
      await screen.findByRole('switch', { name: 'Task due reminders' }),
    );
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Turn off',
      }),
    );
    await screen.findAllByText(
      'Couldn\'t confirm that "Task due reminders" was changed.',
    );
    putAnswer = () =>
      apiError(409, 'RECORD_CHANGED', {
        metadata: {
          record: {
            key: 'reminders',
            version: 3,
            values: { ...reminders, taskDueSoonEnabled: false },
          },
        },
      });
    const [retry] = screen.getAllByRole('button', { name: 'Retry' });
    await user.click(retry as HTMLElement);
    expect(
      await screen.findByText('Turned off "Task due reminders"'),
    ).toBeVisible();
    expect(screen.queryByText(/was just changed by someone else/u)).toBeNull();
  });

  it('shows switches as text to a reader', async () => {
    presetsAnswer = () => ({ data: presets(false) });
    await render('/settings/workflows/presets', {
      'settings:support.workflows': ['read'],
    });
    expect(
      await screen.findByText(enUS.workflowPresets.readOnly),
    ).toBeVisible();
    expect(screen.queryByRole('switch')).toBeNull();
    // Without the assignment rules' read, no way there.
    expect(screen.queryByText('Manage assignment rules')).toBeNull();
  });
});

describe('parameter group Card', () => {
  it('needs 自动关闭 after 提醒, and keeps the draft on a 409 until the latest values are loaded', async () => {
    const user = userEvent.setup();
    putAnswer = () =>
      apiError(409, 'CONFIGURATION_CONFLICT', {
        metadata: {
          current: {
            key: 'waitingCustomer',
            title: 'x',
            revision: 9,
            values: { ...waitingValues, closeAfterDays: 10 },
          },
        },
      });
    await render('/card');
    const close = await screen.findByLabelText('Close after');
    await user.clear(close);
    await user.type(close, '2');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('The closing day must come after the reminder.'),
    ).toBeVisible();
    expect(close).toHaveFocus();
    await user.clear(close);
    await user.type(close, '８');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(enUS.workflows.params.conflict),
    ).toBeVisible();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        json: expect.objectContaining({
          revision: 4,
          values: { ...waitingValues, closeAfterDays: 8 },
        }),
      }),
    );
    expect(close).toHaveValue('8');
    await user.click(screen.getByRole('button', { name: 'Load latest' }));
    expect(close).toHaveValue('10');
  });

  it('offers 重新保存 with the same request id after an unknown outcome', async () => {
    const user = userEvent.setup();
    putAnswer = () => apiError(503);
    await render('/card');
    const remind = await screen.findByLabelText('Remind the owner after');
    await user.clear(remind);
    await user.type(remind, '2');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(enUS.workflows.params.unknown),
    ).toBeVisible();
    putAnswer = (call) => ({
      data: {
        key: 'waitingCustomer',
        title: 'x',
        revision: 5,
        values: (call.json as { values: unknown }).values,
      },
    });
    await user.click(screen.getByRole('button', { name: 'Save again' }));
    await waitFor(() => {
      const puts = api.mock.calls
        .map(([call]) => call)
        .filter((call) => call.method === 'PUT');
      expect(puts).toHaveLength(2);
      expect((puts[1]?.json as { requestId: string }).requestId).toBe(
        (puts[0]?.json as { requestId: string }).requestId,
      );
    });
  });
});

describe('approvers dialog', () => {
  it('names what each item has, adds a role, and saves every item with groups from one', async () => {
    const user = userEvent.setup();
    putAnswer = (call) => ({
      data: {
        key: 'approvers',
        title: 'Approvers',
        revision: 3,
        values: (call.json as { values: unknown }).values,
      },
    });
    await render('/approvers');
    const dialog = await screen.findByRole('dialog', {
      name: enUS.workflows.params.groups.approvers,
    });
    expect(await within(dialog).findByText('Wang')).toBeInTheDocument();
    await user.click(
      within(dialog).getByLabelText(enUS.approvals.items.discount),
    );
    await user.click(await screen.findByRole('option', { name: /Agent/u }));
    // The picker's list stays open after a choice; leaving the field closes it.
    await user.keyboard('{Escape}');
    expect(within(dialog).getByText('Agent (role)')).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole('button', { name: enUS.actions.save }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PUT',
          path: 'workflows/approvals/parameters/approvers',
          json: expect.objectContaining({
            revision: 2,
            values: {
              refund: [{ group: 1, type: 'user', referenceId: 'u-1' }],
              discount: [
                { group: 1, type: 'role', referenceId: 'support-agent' },
              ],
              extendService: [],
              outOfScope: [],
              other: [],
            },
          }),
        }),
      ),
    );
  });
});

describe('编辑提醒设置', () => {
  it('validates, then saves the complete record with its version and closes', async () => {
    const user = userEvent.setup();
    const view = await render('/settings/workflows/presets/reminders');
    const days = await screen.findByLabelText('Service ending reminder');
    await user.clear(days);
    await user.type(days, '200');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Enter a whole number from 1 to 180'),
    ).toBeVisible();
    await user.clear(days);
    await user.type(days, '45');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PUT',
          path: 'supportSettings/reminders',
          json: {
            version: 2,
            values: { ...reminders, serviceExpiringDays: 45 },
          },
        }),
      ),
    );
    await waitFor(() => expect(location()).toBe('/settings/workflows/presets'));
    expect(view.toasts()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ title: 'Saved the reminder settings' }),
      ]),
    );
  });

  it('shows the values and a single Close to a reader', async () => {
    await render('/settings/workflows/presets/reminders', {
      'settings:support.workflows': ['read'],
    });
    expect(
      await screen.findByLabelText('Service ending reminder'),
    ).toBeDisabled();
    expect(
      screen
        .getAllByRole('button', { name: 'Close' })
        .some((button) => button.textContent === 'Close'),
    ).toBe(true);
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});

describe('分配规则', () => {
  it('lists the rules by name with their conditions and people, and asks before disabling one', async () => {
    const user = userEvent.setup();
    ruleWrite = (call) => ({
      data: {
        ...rule('r-1', 'Portal to Wang'),
        ...(call.json as object),
        version: 2,
      },
    });
    const view = await render('/settings/assignment-rules');
    expect(
      await screen.findByRole('link', { name: 'Portal to Wang' }),
    ).toHaveAttribute('href', '/settings/assignment-rules/r-1/edit');
    expect(screen.getAllByText('Channel: Customer portal')[0]).toBeVisible();
    expect(screen.getAllByText('Fixed: Wang Fang')[0]).toBeVisible();
    await user.click(
      screen.getByRole('switch', { name: 'Enable "Portal to Wang"' }),
    );
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Disable assignment rule "Portal to Wang"?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Disable' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'assignmentRules/r-1',
          json: { version: 1, enabled: false },
        }),
      ),
    );
    await waitFor(() =>
      expect(view.toasts()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            title: 'Disabled assignment rule "Portal to Wang"',
          }),
        ]),
      ),
    );
  });

  it('moves a rule to the top through its menu, sending the whole order', async () => {
    const user = userEvent.setup();
    ruleWrite = () => ({
      data: [rule('r-2', 'Night shift'), rule('r-1', 'Portal to Wang')],
    });
    await render('/settings/assignment-rules');
    // Once the page has settled (the feature switch has loaded), the row's menu.
    await screen.findByRole('switch', { name: 'Auto-assignment' });
    await user.click(
      screen.getByRole('button', { name: 'Actions for "Night shift"' }),
    );
    await user.click(
      await screen.findByRole('menuitem', { name: 'Move to top' }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'assignmentRules/reorder',
          json: {
            order: [
              { id: 'r-2', version: 1 },
              { id: 'r-1', version: 1 },
            ],
          },
        }),
      ),
    );
  });

  it('tells a reader with no rules to ask an administrator', async () => {
    rulesAnswer = () => ({ data: [] });
    await render('/settings/assignment-rules', {
      'settings:support.assignmentRules': ['read'],
    });
    expect(
      await screen.findByText(enUS.assignmentRules.empty.readOnly),
    ).toBeVisible();
    expect(screen.queryByRole('link', { name: 'New rule' })).toBeNull();
  });

  it('creates a rule after checking its name and people, with an operation key, and says a taken name on the field', async () => {
    const user = userEvent.setup();
    ruleWrite = () => apiError(409, 'RULE_NAME_TAKEN');
    await render('/settings/assignment-rules/new');
    await user.click(await screen.findByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Enter a name')).toBeVisible();
    expect(screen.getByText('Choose people')).toBeVisible();
    expect(screen.getByLabelText(/Name/u)).toHaveFocus();
    await user.type(screen.getByLabelText(/Name/u), 'Night shift');
    await user.click(screen.getByLabelText('Add a person'));
    await user.click(await screen.findByRole('option', { name: 'Li Lei' }));
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(
      await screen.findByText('A rule with this name exists'),
    ).toBeVisible();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        path: 'assignmentRules',
        json: expect.objectContaining({
          name: 'Night shift',
          strategy: 'fixed',
          assigneeIds: ['u-2'],
          timeWindow: null,
        }),
      }),
    );
  });
});

describe('分配规则 editor options', () => {
  it("keeps a saved rule's disabled service, tag and person, marked, and offers no other disabled service", async () => {
    const user = userEvent.setup();
    rulesAnswer = () => ({
      data: [
        rule('r-1', 'Portal to Wang', {
          serviceIds: ['svc-2'],
          services: [{ id: 'svc-2', name: 'Legacy' }],
          tagIds: ['tag-9'],
          tags: [{ id: 'tag-9', name: 'Old tag' }],
          assignees: [{ id: 'u-1', name: 'Wang Fang', enabled: false }],
        }),
      ],
    });
    await render('/settings/assignment-rules/r-1/edit');
    // Chips for the chosen ones; the editor opens on its heading.
    expect(await screen.findByText('Legacy (disabled)')).toBeVisible();
    expect(screen.getByText('Old tag (disabled)')).toBeVisible();
    expect(screen.getByText('Disabled; will be skipped')).toBeVisible();
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: /Edit assignment rule/u }),
      ).toContainElement(document.activeElement as HTMLElement),
    );
    await user.click(screen.getByRole('combobox', { name: 'Search services' }));
    expect(
      await screen.findByRole('option', { name: 'Premium' }),
    ).toBeVisible();
    expect(
      screen.getByRole('option', { name: 'Legacy (disabled)' }),
    ).toBeVisible();
    expect(screen.queryByRole('option', { name: /Retired/u })).toBeNull();
  });
});

describe('timeline sentences', () => {
  const refs = {
    users: { 'u-1': { name: 'Wang Fang' } },
    tags: {},
    substatuses: {},
    services: {},
  };
  const format = {
    substatusName: () => '—',
    statusLine: () => '',
    number: (n: number) => `#${n}`,
    dateTime: () => '',
    fullDateTime: () => '',
    date: () => '',
    duration: () => '',
  };
  const t = (key: string, options?: Record<string, unknown>) =>
    `${key}${options ? ` ${JSON.stringify(options)}` : ''}`;
  const entry = (
    action: string,
    changes: { field: string; from: unknown; to: unknown }[],
  ) => ({
    id: 'e',
    ticketId: 't',
    at: '2026-10-30T08:00:00.000Z',
    type: 'activity' as const,
    actorType: 'system' as const,
    actorId: null,
    actor: null,
    content: null,
    action,
    changes,
    customerVisible: false,
  });

  it('names the rule that assigned a ticket, the auto-close and the task return', () => {
    expect(
      activitySentences(
        entry('assigned', [
          { field: 'ownerId', from: null, to: 'u-1' },
          { field: 'assignmentRuleId', from: null, to: 'r-1' },
          { field: 'assignmentRuleName', from: null, to: 'Portal to Wang' },
        ]),
        refs,
        'System',
        t,
        format,
      ),
    ).toEqual([
      'tickets.activity.assignedByRule {"rule":"Portal to Wang","to":"Wang Fang"}',
    ]);
    expect(
      activitySentences(
        entry('autoClosed', [{ field: 'closeAfterDays', from: null, to: 7 }]),
        refs,
        'System',
        t,
        format,
      ),
    ).toEqual(['tickets.activity.autoClosed {"days":7}']);
    expect(
      activitySentences(
        entry('taskReturned', [
          { field: 'substatusId', from: 's-1', to: 's-2' },
          { field: 'taskTitle', from: null, to: 'Fix the export' },
        ]),
        refs,
        'System',
        t,
        format,
      ),
    ).toEqual(['tickets.activity.taskReturned {"task":"Fix the export"}']);
  });
});
