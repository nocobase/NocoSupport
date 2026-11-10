import {
  TestI18nProvider,
  createTestI18nRuntime,
} from '@nocobase/i18n/testing';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import {
  createBrowserRouter,
  Link,
  Outlet,
  RouterProvider,
} from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';

import { BackButton } from '#components/back-button';
import { PageHeader } from '#components/page-header';
import { RouteDrawer } from '#components/route-drawer';

import enUS from '../../client/locales/en-US.js';
import { HistoryTrail } from '../../client/routing/history-trail-tracker.js';
import { RouteTreeProvider } from '../../client/routing/route-context.js';

const runtime = await createTestI18nRuntime({
  application: { namespace: '@nocobase/app-template-default', resources: enUS },
});

function I18n({ children }: { readonly children: ReactNode }): ReactElement {
  return <TestI18nProvider runtime={runtime}>{children}</TestI18nProvider>;
}

function Record(): ReactElement {
  return (
    <>
      <PageHeader back={<BackButton />} title='Record 7' />
      <nav>
        <Link to='notes'>Notes tab</Link>
        <Link to='files'>Files tab</Link>
      </nav>
      <Outlet />
    </>
  );
}

// The application pages the button may lead to: it checks its destination against the shell's route tree.
const registered = ['/inbox', '/tickets', '/tickets/:ticketId'].map(
  (path) =>
    ({
      path,
      id: path,
      name: path,
      packageName: 'test',
      auth: 'required',
      authz: 'skip',
      componentLoader: () => Promise.resolve({ default: () => null }),
    }) as AppClientRegisteredRoute,
);

// A real browser history (jsdom's), so the trail sees React Router's positions as the application does.
function renderApp(): ReturnType<typeof createBrowserRouter> {
  const router = createBrowserRouter([
    {
      element: (
        <RouteTreeProvider routes={registered}>
          <HistoryTrail />
          <Outlet />
        </RouteTreeProvider>
      ),
      children: [
        {
          path: '/inbox',
          element: (
            <>
              <h1>Inbox</h1>
              <Link to='/tickets/7'>Open record</Link>
              <Link to='/inbox/company'>Open drawer</Link>
              <Outlet />
            </>
          ),
          children: [
            {
              path: 'company',
              element: (
                <RouteDrawer title='Company' pageTo='/tickets/7'>
                  <p>In the drawer</p>
                </RouteDrawer>
              ),
            },
          ],
        },
        {
          path: '/tickets',
          element: (
            <>
              <h1>Tickets</h1>
              <Outlet />
            </>
          ),
          children: [
            {
              path: ':ticketId',
              element: <Record />,
              children: [
                { path: 'notes', element: <p>Notes</p> },
                { path: 'files', element: <p>Files</p> },
              ],
            },
          ],
        },
      ],
    },
  ]);
  render(<RouterProvider router={router} />, { wrapper: I18n });
  return router;
}

afterEach(() => {
  sessionStorage.clear();
});

describe('BackButton beside the title', () => {
  it('sits to the left of the title, in the page header', () => {
    window.history.replaceState(null, '', '/tickets/7');
    renderApp();
    const header = screen.getByRole('banner');
    const back = screen.getByRole('link', { name: enUS.navigation.back });
    const title = screen.getByRole('heading', { level: 1, name: 'Record 7' });
    expect(header).toContainElement(back);
    expect(
      back.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('returns to the page the person came from, past the tabs switched on the way', async () => {
    window.history.replaceState(null, '', '/inbox');
    const router = renderApp();
    await userEvent.click(screen.getByRole('link', { name: 'Open record' }));
    await userEvent.click(screen.getByRole('link', { name: 'Notes tab' }));
    await userEvent.click(screen.getByRole('link', { name: 'Files tab' }));
    expect(router.state.location.pathname).toBe('/tickets/7/files');

    await userEvent.click(
      screen.getByRole('link', { name: enUS.navigation.back }),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    // Back to the inbox it was opened from, not the tickets list and not the previous tab.
    expect(router.state.location.pathname).toBe('/inbox');
    expect(router.state.historyAction).toBe('POP');
  });

  it('returns past a drawer to the page that opened it', async () => {
    window.history.replaceState(null, '', '/inbox');
    const router = renderApp();
    await userEvent.click(screen.getByRole('link', { name: 'Open drawer' }));
    await userEvent.click(
      await screen.findByRole('button', { name: /full page/iu }),
    );
    expect(router.state.location.pathname).toBe('/tickets/7');

    await userEvent.click(
      screen.getByRole('link', { name: enUS.navigation.back }),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(router.state.location.pathname).toBe('/inbox');
  });

  it('falls back to the parent list when the page was opened directly', async () => {
    sessionStorage.clear();
    window.history.replaceState(null, '', '/tickets/7');
    const router = renderApp();
    await userEvent.click(
      screen.getByRole('link', { name: enUS.navigation.back }),
    );
    expect(router.state.location.pathname).toBe('/tickets');
    expect(router.state.historyAction).toBe('REPLACE');
  });
});
