import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import connections, {
  CONNECTIONS_NS,
  ConnectionSecretInput,
  type ConnectionFormProps,
  type ConnectionView,
} from '../../client/index.js';
import ConnectionsPage from '../../client/pages/connections.js';

// The authorization plugin's client answers from the session's permission snapshot; here the test decides.
const grants = vi.hoisted(() => ({ manage: false }));
vi.mock('@nocobase/app-plugin-authorization/client', () => ({
  useCan: () => ({
    can: grants.manage,
    isPending: false,
    error: undefined,
    retry: () => undefined,
  }),
}));

const connection: ConnectionView = {
  id: 'c1',
  platform: 'fake',
  name: 'Community bot',
  enabled: true,
  settings: { team: 'support' },
  identity: { bot: 'Helper' },
  state: 'error',
  lastError: 'Token revoked',
  checkedAt: '2026-12-01T00:00:00.000Z',
  failures: 2,
  pausedUntil: null,
  secretsSet: ['token'],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

function FakeForm(props: ConnectionFormProps): ReactElement {
  return (
    <ConnectionSecretInput
      field='token'
      label='Bot token'
      secrets={props.secrets}
      secretsSet={props.secretsSet}
      onSecretsChange={props.onSecretsChange}
      disabled={props.disabled}
    />
  );
}

// Both layouts are in the document under jsdom, which applies no CSS: the table is the wide screen's, the list the phone's.
const wide = async () => within(await screen.findByRole('table'));
const phone = async () => within(await screen.findByRole('list'));

async function renderPage(manage: boolean, calls: ApiCall[]) {
  grants.manage = manage;
  return renderWithApp(<ConnectionsPage />, {
    namespace: CONNECTIONS_NS,
    plugins: [
      connections({
        forms: [
          {
            id: 'fake',
            title: { key: 'navigation.connections', ns: CONNECTIONS_NS },
            Form: FakeForm,
          },
        ],
      }),
    ],
    fetch: answerApi((call) => {
      calls.push(call);
      if (call.method === 'GET' && call.path === 'connections')
        return { data: [connection], meta: { total: 1 } };
      if (call.method === 'GET' && call.path === 'connections/platforms')
        return {
          data: [
            {
              id: 'fake',
              secretFields: ['token'],
              webhook: false,
              longLived: false,
            },
          ],
          meta: { total: 1 },
        };
      if (call.method === 'POST' && call.path === 'connections/c1/test')
        return {
          data: { state: 'succeeded', runId: 'r1', error: null, connection },
        };
      if (call.method === 'PATCH' && call.path === 'connections/c1')
        return { data: connection };
      return new Response(null, { status: 404 });
    }),
  });
}

describe('Connections settings page', () => {
  it('lists connections with their state and last error, and tests one', async () => {
    const calls: ApiCall[] = [];
    const view = await renderPage(true, calls);
    const table = await wide();
    expect(await table.findByText('Community bot')).toBeInTheDocument();
    expect(table.getByText('Error')).toBeInTheDocument();
    expect(table.getByText('Token revoked')).toBeInTheDocument();
    const card = await phone();
    expect(card.getByText('Community bot')).toBeInTheDocument();
    expect(card.getByText('Token revoked')).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'Test' })).toBeInTheDocument();

    fireEvent.click(await table.findByRole('button', { name: 'Test' }));
    await waitFor(() =>
      expect(view.toasts().map((toast) => toast.title)).toContain(
        'The connection works.',
      ),
    );
    expect(calls.some((call) => call.path === 'connections/c1/test')).toBe(
      true,
    );
  });

  it('edits through the platform form and sends only typed secrets', async () => {
    const calls: ApiCall[] = [];
    await renderPage(true, calls);
    fireEvent.click(
      await (await wide()).findByRole('button', { name: 'Edit' }),
    );
    expect(await screen.findByText('Set')).toBeInTheDocument();
    const token = screen.getByLabelText('Bot token');
    expect(token).toHaveValue('');
    fireEvent.change(token, { target: { value: 'new-token' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    });
    await waitFor(() =>
      expect(calls.find((call) => call.method === 'PATCH')?.json).toEqual({
        name: 'Community bot',
        enabled: true,
        settings: { team: 'support' },
        secrets: { token: 'new-token' },
      }),
    );
  });

  it('shows a reader no test, edit or delete', async () => {
    await renderPage(false, []);
    const table = await wide();
    expect(await table.findByText('Community bot')).toBeInTheDocument();
    expect(table.getByRole('button', { name: 'Runs' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Test' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add connection' })).toBeNull();
  });
});
