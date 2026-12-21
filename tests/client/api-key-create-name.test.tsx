// The API key create forms of @nocobase/app-plugin-api-keys, whose release took over what this application had
// ejected its own copies for: the name is marked
// required with its label above it, and its error stands right under the field, marked invalid and focused.
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The permission table is the Roles and permissions editor, with its own catalog requests and tests; these pages only
// place it, so it is left out here.
vi.mock(
  '@nocobase/app-plugin-api-keys/client/key-components',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@nocobase/app-plugin-api-keys/client/key-components')
    >()),
    PermissionTable: () => null,
  }),
);

import PersonalKeyCreatePage from '../../node_modules/@nocobase/app-plugin-api-keys/client/pages/personal-key-create.js';
import SystemKeyCreatePage from '../../node_modules/@nocobase/app-plugin-api-keys/client/pages/system-key-create.js';
import packageMetadata from '../../package.json' with { type: 'json' };
import enUS from '../../client/locales/en-US.js';
import apiKeysEnUS from '../../node_modules/@nocobase/app-plugin-api-keys/client/locales/en-US.js';

const NAME_MISSING = 'Enter a name.';
const NAME_ERROR = 'Give the key a name of at most 100 characters.';
const FAILED = 'Could not create the key.';
const session = {
  user: { id: 'u1', name: 'Admin', email: 'admin@example.com' },
  session: { id: 's1' },
};
const getSession = vi.fn(async () => ({ data: session }));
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
let createAnswer: () => unknown;
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'apiKeys/grantable')
    return { data: grantable };
  if (method === 'POST' && (path === 'systemApiKeys' || path === 'apiKeys'))
    return createAnswer();
  return new Response(null, { status: 404 });
});

const keyView = {
  id: 'k1',
  identityId: 'i1',
  name: 'ERP sync',
  description: null,
  prefix: 'nb_',
  expiresAt: null,
  createdAt: '2026-12-17T00:00:00Z',
};

async function renderPage(page: ReactElement) {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/create' element={page} />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/create',
      namespace: packageMetadata.name,
      namespaces: {
        [packageMetadata.name]: enUS,
        '@nocobase/app-plugin-api-keys': apiKeysEnUS,
      },
      fetch: answerApi(api),
      services: (app) => {
        app.container.instance(authenticationClientToken, { getSession });
      },
    },
  );
}

describe.each([
  {
    title: 'system key',
    page: () => <SystemKeyCreatePage />,
    path: 'systemApiKeys',
    // A system key may be created without permissions.
    allowCreate: async () => {},
  },
  {
    title: 'personal key',
    page: () => <PersonalKeyCreatePage />,
    path: 'apiKeys',
    // A personal key needs permissions; "Same as me" gives it the holder's.
    allowCreate: async () => {
      await userEvent.click(screen.getByRole('radio', { name: /Same as me/ }));
    },
  },
])('creating a $title', ({ page, path, allowCreate }) => {
  beforeEach(() => {
    api.mockClear();
    createAnswer = () => ({ data: { key: keyView, secret: 'nb_secret' } });
  });

  it('marks the name required with its label above the field', async () => {
    await renderPage(page());
    const input = await screen.findByRole('textbox', { name: /^Name/ });
    expect(input).toHaveAttribute('aria-required', 'true');
    expect(input).not.toHaveAttribute('aria-invalid');
    const label = document.querySelector(`label[for='${input.id}']`);
    expect(label).toHaveTextContent('Name*');
    // The label and the field share one vertical field, the label first.
    const field = input.closest('[data-slot=field]');
    expect(field).toHaveAttribute('data-orientation', 'vertical');
    expect(field?.firstElementChild).toBe(label);
  });

  it('shows an empty name error under the name, marks it invalid and focuses it', async () => {
    await renderPage(page());
    const input = await screen.findByRole('textbox', { name: /^Name/ });
    await userEvent.click(screen.getByRole('button', { name: 'Create key' }));

    const error = await screen.findByText(NAME_MISSING);
    expect(error).toHaveAttribute('role', 'alert');
    expect(input.closest('[data-slot=field]')).toContainElement(error);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', error.id);
    expect(input).toHaveFocus();
    // A personal key also says that its permissions are missing, after the name.
    expect(screen.getAllByRole('alert')[0]).toBe(error);
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: 'POST' }),
    );

    // Typing takes the error off; submitting empty again brings it back with the focus.
    await userEvent.type(input, ' ');
    expect(screen.queryByText(NAME_MISSING)).not.toBeInTheDocument();
    expect(input).not.toHaveAttribute('aria-invalid');
    await userEvent.click(screen.getByRole('button', { name: 'Create key' }));
    expect(await screen.findByText(NAME_MISSING)).toBeInTheDocument();
    expect(input).toHaveFocus();
  });

  it('puts a name the server refuses under the name and other failures at the foot', async () => {
    createAnswer = () =>
      Response.json(
        { error: { message: 'Invalid name', reason: 'INVALID_NAME' } },
        { status: 400 },
      );
    await renderPage(page());
    const input = await screen.findByRole('textbox', { name: /^Name/ });
    await userEvent.type(input, 'ERP sync');
    await allowCreate();
    await userEvent.click(screen.getByRole('button', { name: 'Create key' }));
    const error = await screen.findByText(NAME_ERROR);
    expect(input.closest('[data-slot=field]')).toContainElement(error);
    await waitFor(() => expect(input).toHaveFocus());

    createAnswer = () =>
      Response.json({ error: { message: 'Broken' } }, { status: 500 });
    await userEvent.click(screen.getByRole('button', { name: 'Create key' }));
    const failure = await screen.findByText(FAILED);
    expect(input.closest('[data-slot=field]')).not.toContainElement(failure);
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('creates the key once the name is filled in', async () => {
    await renderPage(page());
    const input = await screen.findByRole('textbox', { name: /^Name/ });
    await userEvent.type(input, 'ERP sync');
    await allowCreate();
    await userEvent.click(screen.getByRole('button', { name: 'Create key' }));
    expect(await screen.findByText('nb_secret')).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'POST', path }),
    );
  });
});
