import {
  roleScopeType,
  specificUsersScopeType,
} from '@nocobase/app-plugin-users/client';
import { answerApi, renderWithApp } from '@nocobase/app-testing/client';
import { screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

it('validates scopes synchronously and mounts both pickers with the registered props', async () => {
  const role = roleScopeType.defaultParams();
  const people = specificUsersScopeType.defaultParams();
  expect(roleScopeType.validate?.(role)).toBe(true);
  expect(specificUsersScopeType.validate?.(people)).toBe(true);
  expect(roleScopeType.isComplete?.(role)).toBe(false);
  expect(specificUsersScopeType.isComplete?.(people)).toBe(false);
  const change = vi.fn();
  await renderWithApp(
    <>
      <roleScopeType.Editor label='Role' value={role} onChange={change} />
      <specificUsersScopeType.Editor
        label='People'
        value={people}
        onChange={vi.fn()}
      />
    </>,
    {
      namespaces: {
        '@nocobase/app-plugin-users': {
          userScopes: {
            searchUsersFor: 'Select {{label}}',
            searchRolesFor: 'Select {{label}}',
            searchRoles: 'Roles',
            noRolesFound: 'No roles',
            multipleRoles: 'Multiple roles',
            searchUsers: 'People',
            noUsersFound: 'No users',
            loading: 'Loading',
            searching: 'Searching',
          },
        },
      },
      fetch: answerApi(({ path }) =>
        path === 'users/options'
          ? {
              data: {
                roleScopes: [{ key: 'app', label: 'Application', options: [] }],
              },
            }
          : { data: [], meta: { count: 0 } },
      ),
    },
  );
  expect(await screen.findByLabelText('Select People')).toBeInTheDocument();
  expect(await screen.findByLabelText('Select Role')).toBeInTheDocument();
  await waitFor(() =>
    expect(change).toHaveBeenCalledWith({ ...role, scope: 'app' }),
  );
});
