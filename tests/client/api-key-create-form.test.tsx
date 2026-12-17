// The personal and system key create pages, ejected from the API keys plugin: the name is marked required, and a
// missing name is reported under the name field, which turns invalid and takes focus.
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import apiKeys from '@nocobase/app-plugin-api-keys/client';
import {
  AuthorizationSettings,
  authorizationSettingsToken,
} from '@nocobase/app-plugin-authorization/client/settings';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement } from 'react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PersonalKeyCreatePage from '../../client/overrides/@nocobase/app-plugin-api-keys/pages/personal-key-create.js';
import SystemKeyCreatePage from '../../client/overrides/@nocobase/app-plugin-api-keys/pages/system-key-create.js';

const NAMESPACE = '@nocobase/app-plugin-api-keys';
const INVALID_NAME = 'Give the key a name of at most 100 characters.';

const grantable = {
  unrestricted: true,
  grants: [],
  templates: [],
  objectSources: [],
  maxScopedKeyDays: null,
  defaultExpiresInDays: 90,
  mayCreate: true,
  allowSameAsMe: true,
};

const created = (name: string) => ({
  key: {
    id: 'key-1',
    identityId: 'identity-1',
    name,
    description: null,
    expiresAt: null,
  },
  secret: 'not-a-real-secret',
});

let posted: unknown[];
const api = vi.fn(({ method, path, json }: ApiCall) => {
  if (method === 'GET' && path === 'apiKeys/grantable')
    return { data: grantable };
  if (method === 'POST' && (path === 'apiKeys' || path === 'systemApiKeys')) {
    posted.push(json);
    return { data: created((json as { name: string }).name) };
  }
  return new Response(null, { status: 404 });
});

beforeEach(() => {
  posted = [];
  api.mockClear();
});

async function renderPage(page: ReactElement, strict: boolean) {
  renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/create' element={page} />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/create',
      namespace: NAMESPACE,
      plugins: [apiKeys({ routes: false })],
      // The system key's permission table draws the authorization plugin's editor, whose strings that plugin brings;
      // it is not under test here.
      strictTranslations: strict,
      fetch: answerApi(api),
      services: (app) => {
        app.container.instance(authenticationClientToken, {
          getSession: async () => ({ data: null }),
        });
        app.container.instance(
          authorizationSettingsToken,
          new AuthorizationSettings(),
        );
      },
    },
  );
  return screen.findByRole('textbox', { name: /^Name/ });
}

describe.each([
  ['personal', () => <PersonalKeyCreatePage />, 'Same as me'],
  ['system', () => <SystemKeyCreatePage />, undefined],
] as const)('the %s key create form', (_kind, page, scope) => {
  it('marks the name as required before anything is submitted', async () => {
    const name = await renderPage(page(), scope !== undefined);
    expect(name).toHaveAttribute('aria-required', 'true');
    expect(name).not.toHaveAttribute('aria-invalid');
    const label = document.querySelector(`label[for='${name.id}']`);
    expect(label?.textContent).toBe('Name*');
    expect(screen.queryByText(INVALID_NAME)).not.toBeInTheDocument();
  });

  it('reports a missing name under the name field and focuses it', async () => {
    const user = userEvent.setup();
    const name = await renderPage(page(), scope !== undefined);
    await user.click(screen.getByRole('button', { name: 'Create key' }));

    const error = await screen.findByText(INVALID_NAME);
    expect(error).toHaveAttribute('id', `${name.id}-error`);
    expect(screen.getAllByText(INVALID_NAME)).toHaveLength(1);
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAttribute('aria-describedby', error.id);
    expect(name).toHaveFocus();
    // The error sits in the name's own field, right after its control.
    const field = name.closest("[data-slot='field']");
    expect(field).toHaveAttribute('data-invalid', 'true');
    expect(field).toContainElement(error);
    expect(posted).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Create key' }));
    expect(name).toHaveFocus();
  });

  it('creates the key once it has a name', async () => {
    const user = userEvent.setup();
    const name = await renderPage(page(), scope !== undefined);
    await user.click(screen.getByRole('button', { name: 'Create key' }));
    await screen.findByText(INVALID_NAME);

    await user.type(name, 'ERP sync');
    if (scope)
      await user.click(screen.getByRole('radio', { name: /^Same as me/ }));
    await user.click(screen.getByRole('button', { name: 'Create key' }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({ name: 'ERP sync' });
    expect(screen.queryByText(INVALID_NAME)).not.toBeInTheDocument();
  });
});
