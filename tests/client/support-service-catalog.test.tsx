import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  dragSecondBeforeFirst,
  visibleOrder,
} from '../helpers/list-reorder.js';
import enUS from '../../client/locales/en-US.js';
import ServiceCatalogPage from '../../client/pages/support/service-catalog/index.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

const targets = {
  urgent: { firstResponse: 60, nextResponse: 120, resolution: 1440 },
  high: { firstResponse: 120, nextResponse: 240, resolution: 2880 },
  normal: { firstResponse: 240, nextResponse: 480, resolution: 4320 },
  low: { firstResponse: 1440, nextResponse: null, resolution: 7200 },
};
const warnBefore = {
  urgent: { firstResponse: 15, nextResponse: null, resolution: null },
  high: { firstResponse: null, nextResponse: null, resolution: null },
  normal: { firstResponse: null, nextResponse: null, resolution: null },
  low: { firstResponse: null, nextResponse: null, resolution: null },
};
const standard = {
  id: 's-1',
  name: 'Standard support',
  description: null,
  sort: 0,
  enabled: true,
  isDefault: true,
  hoursMode: 'always',
  workDays: null,
  dayStart: null,
  dayEnd: null,
  timezone: null,
  warnBefore,
  targets,
  companyCount: 3,
  updatedAt: '2026-10-01T08:00:00.000Z',
  version: 1,
};
const premium = {
  ...standard,
  id: 's-2',
  name: 'Premium support',
  isDefault: false,
  enabled: false,
  hoursMode: 'custom',
  workDays: [1, 2, 3, 4, 5],
  dayStart: '09:00',
  dayEnd: '18:00',
  timezone: 'Asia/Shanghai',
  companyCount: 0,
  version: 5,
};
const readWrite: Grants = { 'resource:support.services': ['read', 'update'] };
const readOnly: Grants = { 'resource:support.services': ['read'] };

let saveAnswer: (call: ApiCall) => unknown;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'services')
    return { data: [standard, premium] };
  if (call.method === 'GET' && call.path === 'services/s-1')
    return { data: standard };
  if (call.method === 'GET' && call.path === 'services/s-2')
    return { data: premium };
  if (call.method === 'POST' || call.method === 'PATCH')
    return saveAnswer(call);
  return apiError(404, 'NOT_HANDLED');
});

function Pages() {
  return (
    <Routes>
      <Route path='/settings/services' element={<ServiceCatalogPage />} />
    </Routes>
  );
}

function render(route: string, grants: Grants = readWrite) {
  return renderSupport(<Pages />, { route, grants, api });
}

beforeEach(() => {
  api.mockClear();
  saveAnswer = () => apiError(500);
});

const card = (trigger: HTMLElement) =>
  trigger.closest<HTMLElement>('[data-slot="collapsible"]')!;
const triggerOf = (name: string) =>
  screen.findByRole('button', { name: new RegExp(`^${name}`, 'u') });

/** Opens a listed service's card and answers its contents. */
async function open(name: string) {
  const trigger = await triggerOf(name);
  await userEvent.click(trigger);
  expect(trigger).toHaveAttribute('aria-expanded', 'true');
  return within(card(trigger));
}

/** Opens a service and chooses Edit, turning the card into the form. */
async function edit(name: string) {
  const view = await open(name);
  await userEvent.click(
    view.getByRole('button', { name: enUS.support.actions.edit }),
  );
  await view.findByRole('button', { name: enUS.actions.save });
  return view;
}

/** Starts a new service: its card opens at the top, as the form. */
async function create() {
  await userEvent.click(
    await screen.findByRole('button', { name: enUS.services.new }),
  );
  const trigger = (
    await screen.findAllByRole('button', {
      name: new RegExp(`^${enUS.services.newTitle}`, 'u'),
    })
  ).find((button) => button.closest('[data-slot="collapsible"]'))!;
  expect(trigger).toHaveAttribute('aria-expanded', 'true');
  return within(card(trigger));
}

describe('service catalog', () => {
  it('lists each service collapsed, with its hours, companies and status', async () => {
    await render('/settings/services');

    const trigger = await triggerOf(standard.name);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    const row = card(trigger);
    expect(
      within(trigger).getByText(enUS.services.default),
    ).toBeInTheDocument();
    expect(within(row).getByText(/24×7 · 3 companies/u)).toBeInTheDocument();
    expect(within(row).queryByRole('table')).not.toBeInTheDocument();
    const customTrigger = await triggerOf(premium.name);
    expect(
      within(customTrigger).getByText(/Mon–Fri 09:00–18:00 Asia\/Shanghai/u),
    ).toBeInTheDocument();
    // The header row, beside the trigger.
    expect(
      within(customTrigger.parentElement!).getByText(
        enUS.services.status.disabled,
      ),
    ).toBeInTheDocument();
  });

  it('opens a service in place to all of its values, not a form', async () => {
    await render('/settings/services');

    const view = await open(standard.name);
    expect(
      view.getByRole('button', { name: enUS.support.actions.edit }),
    ).toBeInTheDocument();
    expect(view.getByText(enUS.services.detail.yes)).toBeInTheDocument();
    // A target's own warning under it; a target without one shows none.
    expect(
      within(view.getByRole('row', { name: /^Urgent/u })).getByText(
        /^At risk 15 .+ before$/u,
      ),
    ).toBeInTheDocument();
    expect(view.getAllByText(/^At risk .+ before$/u)).toHaveLength(1);
    const normal = view.getByRole('row', {
      name: new RegExp(enUS.services.priority.normal, 'u'),
    });
    expect(within(normal).getByText('4 hours')).toBeInTheDocument();
    expect(within(normal).getByText('8 hours')).toBeInTheDocument();
    expect(within(normal).getByText('3 days')).toBeInTheDocument();
    // An untracked target reads as a dash.
    const low = view.getByRole('row', {
      name: new RegExp(enUS.services.priority.low, 'u'),
    });
    expect(within(low).getByText('—')).toBeInTheDocument();
    expect(view.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('turns into the form on Edit, starting at the name', async () => {
    await render('/settings/services');

    const view = await edit(standard.name);
    expect(view.getByLabelText(/^Name/u)).toHaveValue(standard.name);
    await waitFor(() => expect(view.getByLabelText(/^Name/u)).toHaveFocus());
    expect(view.getByLabelText('Normal · First response')).toHaveValue(4);
    expect(view.getByLabelText('Normal · First response at-risk')).toHaveValue(
      null,
    );
    expect(
      view.queryByRole('button', { name: enUS.support.actions.edit }),
    ).not.toBeInTheDocument();
  });

  it('reads only, with no new, delete or Edit, for who may not change it', async () => {
    await render('/settings/services', readOnly);

    expect(await screen.findByText(enUS.services.readOnly)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: enUS.services.new }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: enUS.support.actions.more.replace('{{name}}', standard.name),
      }),
    ).not.toBeInTheDocument();
    const view = await open(premium.name);
    expect(view.getAllByText(premium.name).length).toBeGreaterThan(1);
    expect(
      view.queryByRole('button', { name: enUS.support.actions.edit }),
    ).not.toBeInTheDocument();
  });
});

describe('catalog order', () => {
  const menu = async (name: string) =>
    userEvent.click(
      await screen.findByRole('button', {
        name: enUS.support.actions.more.replace('{{name}}', name),
      }),
    );

  it('cancels a card drag without saving and accepts the next drop', async () => {
    saveAnswer = vi.fn(() => ({ data: [premium, standard] }));
    await render('/settings/services');
    const transfer = await dragSecondBeforeFirst(true);
    expect(transfer).toHaveBeenCalledWith(
      'application/x-nocosupport-service',
      premium.id,
    );
    expect(saveAnswer).not.toHaveBeenCalled();
    const original = visibleOrder();
    expect(original[0]).toContain(standard.name);
    await dragSecondBeforeFirst();
    await waitFor(() => expect(saveAnswer).toHaveBeenCalledTimes(1));
    expect(visibleOrder()).toEqual(original.reverse());
  });

  it('offers a drag handle on each card', async () => {
    await render('/settings/services');
    expect(
      await screen.findByRole('img', {
        name: enUS.services.reorder.handle.replace('{{name}}', standard.name),
      }),
    ).toBeInTheDocument();
  });

  it('narrows the cards by name, with no handle while searched, and clears the search', async () => {
    await render('/settings/services');
    await triggerOf(standard.name);
    await userEvent.type(
      screen.getByRole('textbox', { name: enUS.services.search.label }),
      'premium',
    );
    const byName = (name: string) =>
      screen.queryByRole('button', { name: new RegExp(`^${name}`, 'u') });
    await waitFor(() => expect(byName(standard.name)).not.toBeInTheDocument());
    expect(byName(premium.name)).toBeInTheDocument();
    expect(
      screen.queryByRole('img', {
        name: enUS.services.reorder.handle.replace('{{name}}', premium.name),
      }),
    ).not.toBeInTheDocument();

    await userEvent.type(
      screen.getByRole('textbox', { name: enUS.services.search.label }),
      'x',
    );
    expect(
      await screen.findByText(enUS.services.empty.noResults),
    ).toBeInTheDocument();
    // The header's and the empty result's: the latter.
    await userEvent.click(
      within(
        screen.getByText(enUS.services.empty.noResults)
          .parentElement as HTMLElement,
      ).getByRole('button', { name: enUS.support.filters.clear }),
    );
    expect(await triggerOf(standard.name)).toBeInTheDocument();
  });

  it('offers no handle while a new service is being written', async () => {
    await render('/settings/services');
    await create();
    expect(
      screen.queryByRole('img', {
        name: enUS.services.reorder.handle.replace('{{name}}', standard.name),
      }),
    ).not.toBeInTheDocument();
  });

  it('moves a service down from its menu, sending the whole order with versions', async () => {
    saveAnswer = vi.fn(() => ({ data: [premium, standard] }));
    const page = await render('/settings/services');

    await menu(standard.name);
    expect(
      screen.queryByRole('menuitem', { name: enUS.services.reorder.moveUp }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.services.reorder.moveDown,
      }),
    );

    await waitFor(() =>
      expect(saveAnswer).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'services/reorder',
          json: {
            order: [
              { id: 's-2', version: 5 },
              { id: 's-1', version: 1 },
            ],
          },
        }),
      ),
    );
    expect(page.toasts()).toEqual([
      expect.objectContaining({
        type: 'success',
        title: enUS.services.reorder.moved.replace('{{name}}', standard.name),
      }),
    ]);
    // The cards' triggers, in the order the page shows them.
    const triggers = screen.getAllByRole('button', {
      name: /^(Standard|Premium) support/u,
    });
    expect(triggers.map((button) => button.textContent)).toEqual([
      expect.stringContaining(premium.name),
      expect.stringContaining(standard.name),
    ]);
  });

  it('says the catalog changed and reads it again when someone reordered first', async () => {
    saveAnswer = () => apiError(409, 'RECORD_CHANGED');
    const page = await render('/settings/services');

    await menu(premium.name);
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.services.reorder.moveUp,
      }),
    );
    await waitFor(() =>
      expect(page.toasts()).toEqual([
        expect.objectContaining({
          type: 'info',
          title: enUS.services.reorder.changed,
        }),
      ]),
    );
  });
});

describe('service form', () => {
  it('checks every rule on submit, sending nothing', async () => {
    saveAnswer = vi.fn(() => apiError(500));
    await render('/settings/services');

    const view = await create();
    expect(view.getByLabelText(/^Name/u)).toHaveValue('');
    // A warning without a time limit, and one as long as its time limit.
    await userEvent.type(
      view.getByLabelText('Low · Next response at-risk'),
      '10',
    );
    await userEvent.type(view.getByLabelText('High · Resolution'), '1');
    await userEvent.type(
      view.getByLabelText('High · Resolution at-risk'),
      '60',
    );
    await userEvent.click(
      view.getByRole('radio', { name: enUS.services.hours.custom }),
    );
    // Monday to Friday are chosen by default: clear them all.
    for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
      await userEvent.click(view.getByRole('checkbox', { name: day }));
    const end = view.getByLabelText(/^Ends/u);
    await userEvent.clear(end);
    await userEvent.type(end, '08:00');
    await userEvent.type(view.getByLabelText('Urgent · First response'), '0');
    await userEvent.click(
      view.getByRole('button', { name: enUS.actions.save }),
    );

    expect(
      await view.findByText(enUS.services.form.nameRequired),
    ).toBeInTheDocument();
    expect(
      view.getByText(enUS.services.form.warnNeedsTarget),
    ).toBeInTheDocument();
    expect(
      view.getByText(enUS.services.form.warnNotShorter),
    ).toBeInTheDocument();
    expect(
      view.getByText(enUS.services.form.workDaysRequired),
    ).toBeInTheDocument();
    expect(
      view.getByText(enUS.services.form.dayEndBeforeStart),
    ).toBeInTheDocument();
    expect(
      view.getByText(enUS.services.form.targetInvalid),
    ).toBeInTheDocument();
    expect(saveAnswer).not.toHaveBeenCalled();
  });

  it('cancels a new service by dropping its card', async () => {
    await render('/settings/services');

    const view = await create();
    await userEvent.click(
      view.getByRole('button', { name: enUS.actions.cancel }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: enUS.services.new }),
      ).toBeEnabled(),
    );
    expect(
      screen
        .getAllByRole('button', {
          name: new RegExp(`^${enUS.services.newTitle}`, 'u'),
        })
        .filter((button) => button.closest('[data-slot="collapsible"]')),
    ).toEqual([]);
  });

  it('saves the whole service in minutes, then shows it and reads the catalog again', async () => {
    saveAnswer = vi.fn((call: ApiCall) => ({
      data: { ...premium, ...(call.json as object), version: 6 },
    }));
    const page = await render('/settings/services');

    const view = await edit(premium.name);
    const name = view.getByLabelText(/^Name/u);
    await userEvent.clear(name);
    await userEvent.type(name, 'Premium');
    const normalFirst = view.getByLabelText('Normal · First response');
    await userEvent.clear(normalFirst);
    await userEvent.type(normalFirst, '3');
    await userEvent.type(
      view.getByLabelText('Normal · First response at-risk'),
      '30',
    );
    const listed = () =>
      api.mock.calls.filter(
        ([call]) => call.method === 'GET' && call.path === 'services',
      ).length;
    const before = listed();
    await userEvent.click(
      view.getByRole('button', { name: enUS.actions.save }),
    );

    await waitFor(() =>
      expect(saveAnswer).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'services/s-2',
          json: expect.objectContaining({
            version: 5,
            name: 'Premium',
            hoursMode: 'custom',
            workDays: [1, 2, 3, 4, 5],
            timezone: 'Asia/Shanghai',
            warnBefore: expect.objectContaining({
              // Each target's own warning, in minutes unless told otherwise; none stays none.
              urgent: {
                firstResponse: 15,
                nextResponse: null,
                resolution: null,
              },
              normal: {
                firstResponse: 30,
                nextResponse: null,
                resolution: null,
              },
            }),
            targets: expect.objectContaining({
              // 4 hours became 3 hours; a target left empty stays untracked.
              normal: {
                firstResponse: 180,
                nextResponse: 480,
                resolution: 4320,
              },
              low: {
                firstResponse: 1440,
                nextResponse: null,
                resolution: 7200,
              },
            }),
          }),
        }),
      ),
    );
    expect(page.toasts()).toEqual([
      expect.objectContaining({
        type: 'success',
        title: enUS.services.saved.replace('{{name}}', 'Premium'),
      }),
    ]);
    // Back to the values, on the same page, with the catalog read again.
    await waitFor(() =>
      expect(view.queryByRole('textbox')).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId('location')).toHaveTextContent(
      /^\/settings\/services$/u,
    );
    await waitFor(() => expect(listed()).toBeGreaterThan(before));
  });

  it('cancels an edit back to the values, sending nothing', async () => {
    saveAnswer = vi.fn(() => apiError(500));
    await render('/settings/services');

    const view = await edit(premium.name);
    await userEvent.type(view.getByLabelText(/^Name/u), ' Plus');
    await userEvent.click(
      view.getByRole('button', { name: enUS.actions.cancel }),
    );
    // What was changed is given up only once it is confirmed.
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: enUS.services.discard.cancel,
      }),
    );
    expect(view.getByLabelText(/^Name/u)).toHaveValue(`${premium.name} Plus`);
    await userEvent.click(
      view.getByRole('button', { name: enUS.actions.cancel }),
    );
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: enUS.services.discard.confirm,
      }),
    );
    await waitFor(() =>
      expect(view.queryByRole('textbox')).not.toBeInTheDocument(),
    );
    expect(view.queryByText(`${premium.name} Plus`)).not.toBeInTheDocument();
    expect(saveAnswer).not.toHaveBeenCalled();
  });

  it('shows a taken name under the name', async () => {
    saveAnswer = () =>
      apiError(409, 'SERVICE_NAME_TAKEN', {
        fieldViolations: [{ field: 'name', reason: 'SERVICE_NAME_TAKEN' }],
      });
    await render('/settings/services');

    const view = await create();
    await userEvent.type(view.getByLabelText(/^Name/u), 'Standard support');
    await userEvent.click(
      view.getByRole('button', { name: enUS.actions.save }),
    );

    expect(
      await view.findByText(enUS.services.form.nameTaken),
    ).toBeInTheDocument();
  });

  it('keeps the default service enabled, and says why', async () => {
    await render('/settings/services');

    const view = await edit(standard.name);
    const enabled = view.getByRole('switch', {
      name: enUS.services.fields.enabled,
    });
    expect(enabled).toBeChecked();
    expect(enabled).toHaveAttribute('aria-disabled', 'true');
    expect(
      view.getByText(enUS.services.defaultMustBeEnabled),
    ).toBeInTheDocument();
  });
});
