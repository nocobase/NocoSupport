import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import ServiceFormPage from '../../client/pages/support/service-catalog/form-page.js';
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
      <Route path='/settings/services' element={<ServiceCatalogPage />}>
        <Route path='new' element={<ServiceFormPage />} />
        <Route path=':serviceId' element={<ServiceFormPage />} />
      </Route>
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

describe('service catalog', () => {
  it('lists the working hours and the normal targets in words', async () => {
    await render('/settings/services');

    const row = (
      await screen.findByRole('link', { name: standard.name })
    ).closest('tr')!;
    expect(within(row).getByText(enUS.services.default)).toBeInTheDocument();
    expect(within(row).getByText('24×7')).toBeInTheDocument();
    expect(within(row).getByText('4 hours')).toBeInTheDocument();
    expect(within(row).getByText('3 days')).toBeInTheDocument();
    const custom = screen
      .getByRole('link', { name: premium.name })
      .closest('tr')!;
    expect(
      within(custom).getByText('Mon–Fri 09:00–18:00 Asia/Shanghai'),
    ).toBeInTheDocument();
    expect(
      within(custom).getByText(enUS.services.status.disabled),
    ).toBeInTheDocument();
  });

  it('reads only, with no new, edit or delete, for who may not change it', async () => {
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
  });

  it('opens a service read-only, without Save', async () => {
    await render('/settings/services/s-2', readOnly);

    expect(await screen.findByLabelText(/^Name/u)).toHaveValue(premium.name);
    expect(screen.getByLabelText(/^Name/u)).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: enUS.actions.save }),
    ).not.toBeInTheDocument();
  });
});

describe('service form', () => {
  it('checks every rule on submit, sending nothing', async () => {
    saveAnswer = vi.fn(() => apiError(500));
    await render('/settings/services/new');

    const name = await screen.findByLabelText(/^Name/u);
    expect(name).toHaveValue('');
    const warn = screen.getByLabelText(/^Warn before breach/u);
    await userEvent.clear(warn);
    await userEvent.type(warn, '100');
    await userEvent.click(
      screen.getByRole('radio', { name: enUS.services.hours.custom }),
    );
    // Monday to Friday are chosen by default: clear them all.
    for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
      await userEvent.click(screen.getByRole('checkbox', { name: day }));
    const end = screen.getByLabelText(/^Ends/u);
    await userEvent.clear(end);
    await userEvent.type(end, '08:00');
    const urgentFirst = screen.getByLabelText('Urgent · First response');
    await userEvent.type(urgentFirst, '0');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.actions.save }),
    );

    expect(
      await screen.findByText(enUS.services.form.nameRequired),
    ).toBeInTheDocument();
    expect(
      screen.getByText(enUS.services.form.warnInvalid),
    ).toBeInTheDocument();
    expect(
      screen.getByText(enUS.services.form.workDaysRequired),
    ).toBeInTheDocument();
    expect(
      screen.getByText(enUS.services.form.dayEndBeforeStart),
    ).toBeInTheDocument();
    expect(
      screen.getByText(enUS.services.form.targetInvalid),
    ).toBeInTheDocument();
    expect(saveAnswer).not.toHaveBeenCalled();
  });

  it('sends the whole service in minutes and goes back with the search', async () => {
    saveAnswer = vi.fn((call: ApiCall) => ({
      data: { ...premium, ...(call.json as object), version: 6 },
    }));
    const view = await render('/settings/services/s-2?q=support');

    const name = await screen.findByLabelText(/^Name/u);
    await userEvent.clear(name);
    await userEvent.type(name, 'Premium');
    const normalFirst = screen.getByLabelText('Normal · First response');
    await userEvent.clear(normalFirst);
    await userEvent.type(normalFirst, '3');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.actions.save }),
    );

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/settings\/services\?q=support$/u,
      ),
    );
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
            normal: { firstResponse: 180, nextResponse: 480, resolution: 4320 },
            low: { firstResponse: 1440, nextResponse: null, resolution: 7200 },
          }),
        }),
      }),
    );
    expect(view.toasts()).toEqual([
      expect.objectContaining({
        type: 'success',
        title: enUS.services.saved.replace('{{name}}', 'Premium'),
      }),
    ]);
  });

  it('shows a taken name under the name', async () => {
    saveAnswer = () =>
      apiError(409, 'SERVICE_NAME_TAKEN', {
        fieldViolations: [{ field: 'name', reason: 'SERVICE_NAME_TAKEN' }],
      });
    await render('/settings/services/new');

    await userEvent.type(
      await screen.findByLabelText(/^Name/u),
      'Standard support',
    );
    await userEvent.click(
      screen.getByRole('button', { name: enUS.actions.save }),
    );

    expect(
      await screen.findByText(enUS.services.form.nameTaken),
    ).toBeInTheDocument();
  });

  it('keeps the default service enabled, and says why', async () => {
    await render('/settings/services/s-1');

    const enabled = await screen.findByRole('switch', {
      name: enUS.services.fields.enabled,
    });
    expect(enabled).toBeChecked();
    expect(enabled).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByText(enUS.services.defaultMustBeEnabled),
    ).toBeInTheDocument();
  });

  it('asks before leaving with unsaved changes', async () => {
    await render('/settings/services/s-2');

    await userEvent.type(await screen.findByLabelText(/^Name/u), ' Plus');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.actions.cancel }),
    );

    const confirm = await screen.findByRole('alertdialog', {
      name: enUS.services.discard.title,
    });
    await userEvent.click(
      within(confirm).getByRole('button', {
        name: enUS.services.discard.cancel,
      }),
    );
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/settings/services/s-2',
    );
  });
});
