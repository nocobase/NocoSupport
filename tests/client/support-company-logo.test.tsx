import type { ApiCall } from '@nocobase/app-testing/client';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import CompanyPage from '../../client/pages/support/companies/detail/index.js';
import {
  agent,
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

const logo = {
  fileId: 'logo-1',
  mimeType: 'image/png',
  contentUrl: '/uploads/support/logo-1.png',
  updatedAt: '2026-10-02T08:00:00.000Z',
};
const base = {
  id: 'c-1',
  name: 'Acme Robotics',
  shortName: null,
  type: 'direct',
  industry: null,
  country: null,
  state: null,
  city: null,
  ownerId: agent.id,
  owner: agent,
  status: 'active',
  updatedAt: '2026-10-01T08:00:00.000Z',
  address: null,
  website: null,
  linkedin: null,
  annualRevenue: null,
  currency: null,
  employees: null,
  description: null,
  shareTickets: false,
  createdAt: '2026-09-01T08:00:00.000Z',
  version: 2,
  contactCount: null,
  portalContactCount: null,
  serviceCount: null,
  logo: null as typeof logo | null,
  can: { edit: true, delete: false },
};
const editor: Grants = {
  'composite:support.companies': ['view', 'edit'],
};
const viewer: Grants = { 'composite:support.companies': ['view'] };

let company = base;
const reloadList = vi.fn();
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'companies/c-1')
    return { data: company };
  if (call.method === 'GET' && call.path === 'companies/c-1/files')
    return { data: { files: [], can: { update: company.can.edit } } };
  if (call.method === 'GET' && call.path === 'uploadPolicy')
    return {
      data: {
        maxFileSize: 20 * 1024 * 1024,
        maxFiles: 10,
        blockedExtensions: [],
        unattachedRetentionHours: 24,
      },
    };
  if (call.method === 'PUT' && call.path === 'companies/c-1/logo')
    return { data: logo };
  if (call.method === 'DELETE' && call.path === 'companies/c-1/logo')
    return new Response(null, { status: 204 });
  if (call.method === 'GET' && call.path === 'supportAssignees')
    return { data: [agent] };
  return apiError(404, 'NOT_HANDLED');
});

function Pages() {
  return (
    <Routes>
      <Route
        path='/companies'
        element={
          <Outlet context={{ reload: reloadList, afterDelete: reloadList }} />
        }
      >
        <Route path=':companyId' element={<CompanyPage />}>
          <Route path='*' element={null} />
        </Route>
      </Route>
    </Routes>
  );
}

function render(grants: Grants) {
  return renderSupport(<Pages />, {
    route: '/companies/c-1/attachments',
    grants,
    api,
  });
}

const header = async () =>
  (await screen.findByRole('heading', { name: base.name })).closest(
    'header',
  ) as HTMLElement;

beforeEach(() => {
  api.mockClear();
  reloadList.mockClear();
  company = base;
});

describe("a company's logo in the page header", () => {
  it('shows a building icon without a logo, and no control to who may not edit', async () => {
    company = { ...base, can: { edit: false, delete: false } };
    await render(viewer);

    const head = await header();
    expect(
      head.querySelector('[data-slot="company-logo-placeholder"]'),
    ).not.toBeNull();
    expect(head.querySelector('[data-slot="company-logo"]')).toHaveAttribute(
      'aria-hidden',
    );
    expect(
      screen.queryByRole('button', { name: enUS.companies.logo.change }),
    ).not.toBeInTheDocument();
  });

  it('lets an editor upload a logo, refusing what is not an image', async () => {
    await render(editor);
    await header();
    const control = screen.getByRole('button', {
      name: enUS.companies.logo.change,
    });
    await userEvent.click(control);
    expect(
      await screen.findByRole('menuitem', { name: enUS.companies.logo.upload }),
    ).toBeInTheDocument();
    // Nothing to remove yet.
    expect(
      screen.queryByRole('menuitem', { name: enUS.companies.logo.remove }),
    ).not.toBeInTheDocument();

    const input = screen.getByTestId('company-logo-input');
    fireEvent.change(input, {
      target: {
        files: [
          new File(['%PDF'], 'brochure.pdf', { type: 'application/pdf' }),
        ],
      },
    });
    expect(
      await screen.findByText(enUS.companies.logo.notImage),
    ).toBeInTheDocument();
    expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(false);

    fireEvent.change(input, {
      target: {
        files: [new File(['png'], 'logo.png', { type: 'image/png' })],
      },
    });
    expect(
      await screen.findByText(enUS.companies.logo.updated),
    ).toBeInTheDocument();
    const put = api.mock.calls.find(([call]) => call.method === 'PUT')?.[0];
    expect(put?.path).toBe('companies/c-1/logo');
    expect(put?.json).toMatchObject({ fileId: expect.any(String) });
    expect(reloadList).toHaveBeenCalled();
  });

  it('lets an editor replace or remove a logo', async () => {
    company = { ...base, logo };
    await render(editor);
    await header();
    await userEvent.click(
      screen.getByRole('button', { name: enUS.companies.logo.change }),
    );
    expect(
      await screen.findByRole('menuitem', {
        name: enUS.companies.logo.replace,
      }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('menuitem', { name: enUS.companies.logo.remove }),
    );
    expect(
      await screen.findByText(enUS.companies.logo.removed),
    ).toBeInTheDocument();
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'DELETE' && call.path === 'companies/c-1/logo',
      ),
    ).toBe(true);
    await waitFor(() =>
      expect(
        document.querySelector('header [data-slot="company-logo-placeholder"]'),
      ).not.toBeNull(),
    );
  });
});
