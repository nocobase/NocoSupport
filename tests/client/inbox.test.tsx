import { apiClientToken, realtimeClientToken } from '@nocobase/app-client';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  authorizationClientToken,
} from '@nocobase/app-plugin-authorization/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import inAppNotification from '@nocobase/app-plugin-notification-in-app/client/plugin';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import packageMetadata from '../../package.json' with { type: 'json' };
import locales from '../../client/locales/index.js';
import { TooltipProvider } from '../../client/components/ui/tooltip';
import InboxRoutePage from '../../client/overrides/@nocobase/app-plugin-notification-in-app/pages/inbox.js';
import { supportInboxPlugin } from '../helpers/support-inbox-plugin.js';

const messages = [
  {
    id: 'm1',
    deliveryId: 'd1',
    notificationId: 'n1',
    title: 'Weekly report is ready',
    body: 'The sales report for week 40 is ready.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'm2',
    deliveryId: 'd2',
    notificationId: 'n2',
    title: 'Backup finished',
    body: 'All databases were backed up.',
    readAt: '2026-10-01T09:00:00.000Z',
    createdAt: '2026-10-01T07:00:00.000Z',
  },
];

const api = vi.fn(({ path }: ApiCall) => {
  // A colleague with no grants: only the in-app items.
  if (path === 'authorization/permissions')
    return { data: { unrestricted: false, permissions: [] } };
  if (path === 'notificationInApp/unreadCount') return { data: { count: 2 } };
  if (path === 'notificationInApp/messages')
    return { data: messages, meta: {} };
  if (path === 'notificationInApp/messages/m1/markRead') {
    return { data: { ...messages[0], readAt: '2026-10-01T10:00:00.000Z' } };
  }
  return new Response(null, { status: 404 });
});

function renderInbox(route = '/inbox') {
  return renderWithApp(
    <AuthenticationProvider>
      <TooltipProvider>
        <InboxRoutePage />
      </TooltipProvider>
    </AuthenticationProvider>,
    {
      route,
      plugins: [inAppNotification(), supportInboxPlugin()],
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: locales },
      fetch: answerApi(api),
      services: (app) => {
        app.container.singleton(
          authorizationClientToken,
          (resolver) =>
            new AuthorizationClient(resolver.resolve(apiClientToken)),
        );
        app.container.instance(authenticationClientToken, {
          getSession: async () => ({
            data: { user: { id: 'user-1' }, session: { id: 'session-1' } },
          }),
        });
        // Keep realtime hooks real while preventing a WebSocket connection in this page test.
        const realtime = app.container.resolve(realtimeClientToken);
        vi.spyOn(realtime, 'watch').mockReturnValue({ close: vi.fn() });
        vi.spyOn(realtime, 'subscribe').mockReturnValue(vi.fn());
        vi.spyOn(realtime, 'onOpen').mockReturnValue(vi.fn());
      },
    },
  );
}

it("lists the plugin's messages as notifications and marks one read when it is opened", async () => {
  await renderInbox();
  expect(
    await screen.findByRole('heading', { name: 'Inbox', level: 1 }),
  ).toBeInTheDocument();
  expect(await screen.findByText('Backup finished')).toBeInTheDocument();
  // Selecting an item shows it and marks it read.
  fireEvent.click(screen.getAllByText('Weekly report is ready')[0]!);
  expect(
    await screen.findByRole('heading', {
      name: 'Weekly report is ready',
      level: 2,
    }),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith({
      path: 'notificationInApp/messages/m1/markRead',
      method: 'POST',
    }),
  );
});

it('leaves Pending out, since no notice asks for a decision', async () => {
  // An address that still names the view opens the whole inbox.
  await renderInbox('/inbox?view=todo');
  expect(await screen.findByText('Backup finished')).toBeInTheDocument();
  // The page hides the plugin's first tab by its position: it has to stay Pending.
  const [pending, unread, all] = screen.getAllByRole('tab');
  expect(pending).toHaveTextContent('Pending');
  expect(
    pending!.closest(
      String.raw`.\[\&_\[data-slot\=tabs-trigger\]\:first-child\]\:hidden`,
    ),
  ).not.toBeNull();
  expect(unread).toHaveTextContent('Unread');
  expect(all).toHaveAttribute('aria-selected', 'true');
  // The type filter offers no decisions either.
  fireEvent.click(screen.getByRole('combobox', { name: 'Type' }));
  expect(
    await screen.findByRole('option', { name: 'Today' }),
  ).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Decisions' })).toBeNull();
});
