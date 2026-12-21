import { apiClientToken } from '@nocobase/app-client';
import authentication from '@nocobase/app-plugin-authentication/client/plugin';
import {
  AuthorizationClient,
  authorizationClientToken,
} from '@nocobase/app-plugin-authorization/client';
import users from '@nocobase/app-plugin-users/client/plugin';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { NamespaceScope } from '@nocobase/i18n/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import locales from '../../client/locales/index.js';
import UsersPage from '../../client/overrides/@nocobase/app-plugin-users/pages/users/users.js';
import packageMetadata from '../../package.json' with { type: 'json' };
import { LocationProbe } from '../helpers/location-probe.js';
import { apiError } from '../helpers/support-client.js';

// The Users plugin's list as this application overrides it: colleagues and customer portal accounts on two tabs. What
// the plugin's own parts do (its actions, dialogs and forms) is the plugin's to test.

const row = (id: string, name: string, roles: object) => ({
  id,
  name,
  username: id,
  email: `${id}@example.test`,
  disabledAt: null,
  createdAt: '2026-10-01T08:00:00.000Z',
  roleScopes: roles,
});
const option = (value: string, label: string, assignable: boolean) => ({
  value,
  label,
  assignable,
  removable: assignable,
});
const options = {
  data: {
    deletionEnabled: true,
    roleScopes: [
      {
        key: 'app',
        label: 'Application roles',
        selection: 'multiple',
        requiredOnCreate: false,
        options: [option('agent', 'Support agent', true)],
      },
      {
        key: 'customerPortal',
        label: 'Customer portal',
        selection: 'multiple',
        requiredOnCreate: false,
        options: [option('customer', 'Customer', false)],
      },
    ],
  },
};

let contactsAnswer: () => unknown;
const api = vi.fn((call: ApiCall): unknown => {
  const path = call.path.split('?')[0];
  const query = {
    ...Object.fromEntries(new URLSearchParams(call.path.split('?')[1] ?? '')),
    ...call.query,
  } as Record<string, unknown>;
  if (path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'users/options') return options;
  if (path === 'contacts') return contactsAnswer();
  if (path === 'users')
    return query.role === 'customer'
      ? {
          data: [row('carla', 'Carla', { customerPortal: ['customer'] })],
          meta: { total: 1 },
        }
      : {
          data: [row('alice', 'Alice', { app: ['agent'] })],
          meta: { total: 1 },
        };
  if (path === 'users/invitations') return { data: [], meta: { total: 0 } };
  return apiError(404);
});

const listQueries = () =>
  api.mock.calls
    .map(([call]) => call)
    .filter((call) => call.path.split('?')[0] === 'users')
    .map((call) => ({
      ...Object.fromEntries(new URLSearchParams(call.path.split('?')[1] ?? '')),
      ...call.query,
    }));

function render(route: string) {
  return renderWithApp(
    <>
      <Routes>
        <Route
          path='/settings/users'
          element={
            // As the shell renders an overridden plugin page: in the plugin's namespace.
            <NamespaceScope ns='@nocobase/app-plugin-users'>
              <UsersPage />
            </NamespaceScope>
          }
        />
      </Routes>
      <LocationProbe />
    </>,
    {
      route,
      plugins: [authentication(), users()],
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: locales },
      services: (app) =>
        app.container.instance(
          authorizationClientToken,
          new AuthorizationClient(app.container.resolve(apiClientToken)),
        ),
      fetch: answerApi(api),
    },
  );
}

const params = () =>
  new URL(screen.getByTestId('location').textContent ?? '', 'http://x')
    .searchParams;

beforeEach(() => {
  api.mockClear();
  contactsAnswer = () => ({
    data: [
      {
        id: 'c-1',
        company: { id: 'co-1', name: 'Northwind' },
        portal: { userId: 'carla' },
      },
    ],
    meta: { total: 1 },
  });
});

it('opens on the staff, with their roles and the ways to add one', async () => {
  await render('/settings/users');
  expect(await screen.findByText('alice@example.test')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Staff' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(screen.getByText('Support agent')).toBeVisible();
  expect(screen.getByRole('button', { name: 'New user' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Invite users' })).toBeVisible();
  // The list was never read without its kind: no customer account shows among the staff, not even for a moment.
  expect(listQueries()).not.toHaveLength(0);
  for (const query of listQueries())
    expect(query).toMatchObject({
      roleScope: 'customerPortal',
      role: 'staff',
    });
  expect(
    api.mock.calls.some(([call]) => call.path.startsWith('contacts')),
  ).toBe(false);
});

it('lists the customer accounts apart, with the company each belongs to', async () => {
  const user = userEvent.setup();
  await render('/settings/users?status=enabled');
  await screen.findByText('alice@example.test');
  await user.click(screen.getByRole('link', { name: 'Customer accounts' }));
  expect(await screen.findByText('carla@example.test')).toBeVisible();
  expect(screen.queryByText('alice@example.test')).toBeNull();
  expect(params().get('status')).toBe('enabled');
  expect(
    await screen.findByRole('link', { name: 'Northwind' }),
  ).toHaveAttribute('href', '/companies/co-1/contacts/c-1');
  expect(screen.getByRole('columnheader', { name: 'Company' })).toBeVisible();
  // A customer's account comes from its contact, so none is created or invited here.
  expect(screen.queryByRole('button', { name: 'New user' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Invite users' })).toBeNull();
});

it('offers to delete a colleague, never a customer, whose access is turned off on the contact', async () => {
  const user = userEvent.setup();
  await render('/settings/users');
  await user.click(
    await screen.findByRole('button', { name: 'Actions for Alice' }),
  );
  await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
  expect(await screen.findByText(/hand them over first/u)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await user.click(
    await screen.findByRole('link', { name: 'Customer accounts' }),
  );
  await user.click(
    await screen.findByRole('button', { name: 'Actions for Carla' }),
  );
  expect(
    await screen.findByRole('menuitem', { name: 'Disable' }),
  ).toBeVisible();
  expect(screen.queryByRole('menuitem', { name: 'Delete' })).toBeNull();
});

it('opens the address the customers had before on their tab', async () => {
  await render('/settings/users?view=customers');
  expect(await screen.findByText('carla@example.test')).toBeVisible();
  expect(params().get('view')).toBeNull();
});

it('leaves the company empty for who may not read contacts, and says any other failure', async () => {
  contactsAnswer = () => apiError(403);
  const view = await render('/settings/users?view=customers');
  await screen.findByText('carla@example.test');
  await waitFor(() =>
    expect(
      api.mock.calls.some(([call]) => call.path.startsWith('contacts')),
    ).toBe(true),
  );
  expect(screen.queryByRole('alert')).toBeNull();
  view.unmount();
  contactsAnswer = () => apiError(404);
  await render('/settings/users?view=customers');
  expect(await screen.findByRole('alert')).toBeVisible();
});

it('does not count the tab as a filter, and clearing the filters stays on it', async () => {
  const user = userEvent.setup();
  await render('/settings/users?view=customers');
  await screen.findByText('carla@example.test');
  expect(screen.queryByRole('button', { name: /Clear/u })).toBeNull();
  await user.type(screen.getByRole('textbox'), 'car');
  await waitFor(() => expect(params().get('q')).toBe('car'));
  await user.click(
    (await screen.findAllByRole('button', { name: /Clear/u }))[0]!,
  );
  await waitFor(() => expect(params().get('q')).toBeNull());
  expect(params().get('role')).toBe('customer');
  expect(screen.getByRole('textbox')).toHaveValue('');
});

it('offers the staff only the roles a colleague can hold', async () => {
  const user = userEvent.setup();
  await render('/settings/users?roleScope=app&role=agent');
  await screen.findByText('alice@example.test');
  await user.click(screen.getByRole('combobox', { name: /role/iu }));
  const list = await screen.findByRole('listbox');
  expect(within(list).getByText(/Support agent/u)).toBeVisible();
  expect(within(list).queryByText(/Customer/u)).toBeNull();
});
