import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  warnPercent: 20,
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
const readWrite: Grants = { 'settings:support.services': ['read', 'update'] };
const readOnly: Grants = { 'settings:support.services': ['read'] };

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

/** Starts a new service: its card opens at the top. */
async function create() {
  await userEvent.click(
    await screen.findByRole('button', { name: enUS.services.new }),
  );
  const trigger = await triggerOf(enUS.services.newTitle);
  expect(trigger).toHaveAttribute('aria-expanded', 'true');
  return within(card(trigger));
}

describe('service catalog', () => {
  it('lists each service collapsed, with its hours, companies and status', async () => {
    await render('/settings/services');

    const trigger = await triggerOf(standard.name);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    const row = card(trigger);
    expect(within(row).getByText(enUS.services.default)).toBeInTheDocument();
    expect(within(row).getByText(/24×7 · 3 companies/u)).toBeInTheDocument();
    expect(within(row).queryByRole('textbox')).not.toBeInTheDocument();
    const custom = card(await triggerOf(premium.name));
    expect(
      within(custom).getByText(/Mon–Fri 09:00–18:00 Asia\/Shanghai/u),
    ).toBeInTheDocument();
    expect(
      within(custom).getByText(enUS.services.status.disabled),
    ).toBeInTheDocument();
  });

  it('opens a service in place to its whole form, with Save once something changed', async () => {
    await render('/settings/services');

    const view = await open(standard.name);
    expect(view.getByLabelText(/^Name/u)).toHaveValue(standard.name);
    expect(view.getByLabelText('Normal · First response')).toHaveValue('4');
    const save = view.getByRole('button', { name: enUS.actions.save });
    expect(save).toBeDisabled();
    await userEvent.type(view.getByLabelText(/^Name/u), ' Plus');
    expect(save).toBeEnabled();
  });

  it('reads only, with no new, delete or Save, for who may not change it', async () => {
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
    expect(view.getByLabelText(/^Name/u)).toHaveValue(premium.name);
    expect(view.getByLabelText(/^Name/u)).toBeDisabled();
    expect(
      view.queryByRole('button', { name: enUS.actions.save }),
    ).not.toBeInTheDocument();
  });
});

describe('service form', () => {
  it('checks every rule on submit, sending nothing', async () => {
    saveAnswer = vi.fn(() => apiError(500));
    await render('/settings/services');

    const view = await create();
    expect(view.getByLabelText(/^Name/u)).toHaveValue('');
    const warn = view.getByLabelText(/^Warn before breach/u);
    await userEvent.clear(warn);
    await userEvent.type(warn, '100');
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
    expect(view.getByText(enUS.services.form.warnInvalid)).toBeInTheDocument();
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
        screen.queryByRole('button', {
          name: new RegExp(`^${enUS.services.newTitle}`, 'u'),
        }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole('button', { name: enUS.services.new }),
    ).toBeEnabled();
  });

  it('saves the whole service in minutes and reads the catalog again', async () => {
    saveAnswer = vi.fn((call: ApiCall) => ({
      data: { ...premium, ...(call.json as object), version: 6 },
    }));
    const page = await render('/settings/services?q=support');

    const view = await open(premium.name);
    const name = view.getByLabelText(/^Name/u);
    await userEvent.clear(name);
    await userEvent.type(name, 'Premium');
    const normalFirst = view.getByLabelText('Normal · First response');
    await userEvent.clear(normalFirst);
    await userEvent.type(normalFirst, '3');
    const listed = api.mock.calls.filter(
      ([call]) => call.method === 'GET' && call.path === 'services',
    ).length;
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
    // The page stays where it was, and the catalog is read again.
    expect(screen.getByTestId('location')).toHaveTextContent(
      /^\/settings\/services\?q=support$/u,
    );
    await waitFor(() =>
      expect(
        api.mock.calls.filter(
          ([call]) => call.method === 'GET' && call.path === 'services',
        ).length,
      ).toBeGreaterThan(listed),
    );
  });

  it('cancels unsaved edits back to the listed service', async () => {
    await render('/settings/services');

    const view = await open(premium.name);
    await userEvent.type(view.getByLabelText(/^Name/u), ' Plus');
    await userEvent.click(
      view.getByRole('button', { name: enUS.actions.cancel }),
    );
    await waitFor(() =>
      expect(view.getByLabelText(/^Name/u)).toHaveValue(premium.name),
    );
    expect(
      view.getByRole('button', { name: enUS.actions.save }),
    ).toBeDisabled();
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

    const view = await open(standard.name);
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
