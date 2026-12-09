import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import CompanyContactsTab from '../../client/pages/support/companies/detail/contacts.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

const company = { id: 'c-1', name: 'Acme Robotics' };
const person = (
  id: string,
  name: string,
  extra: Record<string, unknown> = {},
) => ({
  id,
  name,
  companyId: company.id,
  company,
  phone: null,
  email: null,
  jobTitle: null,
  gender: 'unknown',
  employed: true,
  primary: false,
  portalAccess: false,
  portal: { enabled: false, lastSignInAt: null },
  updatedAt: '2026-10-01T08:00:00.000Z',
  ...extra,
});
const contacts = [
  person('p-1', 'Zhou Kai', { jobTitle: 'Engineer' }),
  person('p-2', 'Li Lei', {
    primary: true,
    jobTitle: 'Operations director',
    phone: '138 0000 0201',
    email: 'lilei@acme.test',
    gender: 'male',
    portalAccess: true,
    portal: { enabled: true, lastSignInAt: '2026-10-20T08:30:00.000Z' },
  }),
  person('p-3', 'Han Mei'),
  person('p-4', 'Wang Fang', { employed: false }),
];
const all: Grants = {
  'composite:support.contacts': ['view', 'create', 'edit', 'delete'],
};

let contactsAnswer: (call: ApiCall) => unknown;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'contacts')
    return contactsAnswer(call);
  return apiError(404, 'NOT_HANDLED');
});

/** The tab under a stand-in for the company page, which gives it the company through the outlet context. */
function Pages() {
  return (
    <Routes>
      <Route
        path='/companies/:companyId'
        element={
          <Outlet
            context={{
              company,
              reloadCompany: () => undefined,
              focusTitle: () => undefined,
              reportFiles: () => undefined,
            }}
          />
        }
      >
        <Route path='contacts' element={<CompanyContactsTab />} />
      </Route>
    </Routes>
  );
}

function render(grants: Grants = all) {
  return renderSupport(<Pages />, {
    route: '/companies/c-1/contacts',
    grants,
    api,
  });
}

beforeEach(() => {
  api.mockClear();
  contactsAnswer = () => ({
    data: contacts,
    meta: { page: 1, pageSize: 100, total: contacts.length },
  });
});

describe("a company's contacts", () => {
  it('reads them whole, the primary contact first', async () => {
    await render();

    const list = (await screen.findAllByRole('list'))[0]!;
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => within(item).getAllByRole('link')[0]!.textContent),
    ).toEqual(['Li Lei', 'Han Mei', 'Zhou Kai']);
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'contacts',
        query: expect.objectContaining({
          companyId: 'c-1',
          pageSize: '100',
          sort: 'primary',
          order: 'desc',
        }),
      }),
    );
    expect(
      within(list).getByRole('img', {
        name: enUS.contacts.badge.primary,
      }),
    ).toBeInTheDocument();
  });

  it('copies a contact’s phone or email with a click, and opens the contact from its row', async () => {
    await render();

    const name = await screen.findByRole('link', { name: 'Li Lei' });
    expect(name).toHaveAttribute('href', '/companies/c-1/contacts/p-2');
    const row = name.closest('li')!;
    const copyPhone = enUS.contacts.directory.copy.replace(
      '{{field}}',
      enUS.contacts.fields.phone,
    );
    expect(
      within(row).getByRole('button', {
        name: `${copyPhone} 138 0000 0201`,
      }),
    ).toBeInTheDocument();
    expect(
      within(row).getByRole('button', {
        name: `${enUS.contacts.directory.copy.replace(
          '{{field}}',
          enUS.contacts.fields.email,
        )} lilei@acme.test`,
      }),
    ).toBeInTheDocument();
    expect(within(row).queryByRole('link', { name: /lilei/u })).toBeNull();
  });

  it('says each contact’s gender, and no longer who can sign in to the portal', async () => {
    await render();

    const row = (await screen.findByRole('link', { name: 'Li Lei' })).closest(
      'li',
    )!;
    expect(
      within(row).getByText(enUS.contacts.gender.male),
    ).toBeInTheDocument();
    expect(
      within(row).queryByText(enUS.contacts.portalBadge.on),
    ).not.toBeInTheDocument();
    // An unknown gender says nothing.
    const other = screen.getByRole('link', { name: 'Han Mei' }).closest('li')!;
    expect(
      within(other).queryByText(enUS.contacts.gender.unknown),
    ).not.toBeInTheDocument();
  });

  it('folds away those who have left', async () => {
    await render();

    await screen.findByRole('link', { name: 'Li Lei' });
    expect(
      screen.queryByRole('link', { name: 'Wang Fang' }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', {
        name: enUS.contacts.directory.former_one.replace('{{count}}', '1'),
      }),
    );
    expect(
      await screen.findByRole('link', { name: 'Wang Fang' }),
    ).toBeInTheDocument();
  });

  it('offers delete in a menu to who may delete, and no menu to anyone else', async () => {
    await render();
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.support.actions.more.replace('{{name}}', 'Li Lei'),
      }),
    );
    // The name opens the contact; the menu holds only Delete.
    expect(
      (await screen.findAllByRole('menuitem')).map((item) => item.textContent),
    ).toEqual([enUS.support.actions.delete]);
  });

  it('shows no menu without delete permission', async () => {
    await render({ 'composite:support.contacts': ['view'] });

    await screen.findByRole('link', { name: 'Li Lei' });
    expect(
      screen.queryByRole('button', {
        name: enUS.support.actions.more.replace('{{name}}', 'Li Lei'),
      }),
    ).not.toBeInTheDocument();
  });

  it('links to the full list for a company with more than it reads', async () => {
    contactsAnswer = () => ({
      data: contacts,
      meta: { page: 1, pageSize: 100, total: 130 },
    });
    await render();

    // A link styled as a button: the role the button primitive gives it.
    expect(
      await screen.findByRole('button', {
        name: enUS.contacts.directory.viewAll.replace('{{count}}', '130'),
      }),
    ).toHaveAttribute('href', '/contacts?companyId=c-1');
  });
});
