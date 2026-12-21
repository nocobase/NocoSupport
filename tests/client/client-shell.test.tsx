import userEvent from '@testing-library/user-event';
import {
  createAppSidebarPreferenceStore,
  SidebarPreferenceProvider,
} from '../../client/layouts/use-sidebar-preference.js';
import {
  apiClientToken,
  realtimeClientToken,
  ClientApplicationContext,
  NavigationGuardProvider,
  type ClientApplication,
  createAppClientConfig,
} from '@nocobase/app-client';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  authorizationClientToken,
} from '@nocobase/app-plugin-authorization/client';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType, ReactElement } from 'react';
import { Link, Outlet, MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BackButton } from '#components/back-button';
import { AppRouter } from '../../client/routing/app-router.tsx';
import {
  NAVIGATION_COUNTS,
  type NavigationCountName,
} from '../../server/support/navigation-counts.ts';
import { AppThemeProvider } from '../../client/theme/index.ts';

vi.mock('../../package.json', () => ({
  default: {
    name: 'team-portal',
    version: '9.0.0',
    nocobase: {
      templatePackage: '@nocobase/app-template-enterprise',
      defaultTemplateVersion: '1.2.3',
    },
  },
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The sidebar's entries; the header's breadcrumb names the current page as well. */
const sidebar = (): HTMLElement =>
  document.querySelector<HTMLElement>('[data-slot=sidebar]') ?? document.body;
const findSidebarLink = (name: string): Promise<HTMLElement> =>
  waitFor(() => within(sidebar()).getByRole('link', { name }));

describe('application shell', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      addEventListener: vi.fn(),
      addListener: vi.fn(),
      dispatchEvent: vi.fn(),
      matches:
        query === '(prefers-color-scheme: dark)' ||
        query === '(min-width: 768px)',
      media: query,
      onchange: null,
      removeEventListener: vi.fn(),
      removeListener: vi.fn(),
    }));
  });

  it('wraps authenticated application pages with navigation and user controls', async () => {
    renderApplication('/', true);

    expect(
      await screen.findByRole('navigation', { name: 'Application navigation' }),
    ).toBeVisible();
    expect(await findSidebarLink('Home')).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(
      screen
        .getByRole('complementary', { name: 'Application navigation' })
        .querySelector('[data-sidebar="sidebar"]'),
    ).toHaveClass('bg-sidebar');
    expect(
      within(sidebar()).getByRole('link', { name: 'Home' }),
    ).toHaveAttribute('data-active');
    expect(within(sidebar()).getByRole('link', { name: 'Home' })).toHaveClass(
      'data-active:bg-sidebar-primary',
      'data-active:text-sidebar-primary-foreground',
      'ring-sidebar-ring',
    );
    // The account menu exposes user details in its panel without a native tooltip.
    expect(
      await screen.findByRole('button', { name: 'Open account menu' }),
    ).not.toHaveAttribute('title');
    expect(
      screen.queryByRole('button', { name: 'Theme' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Settings' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'NocoBase' })).toHaveAttribute(
      'href',
      'https://www.nocobase.com',
    );
    expect(
      screen.getByText('NocoBase', { selector: 'a' }).parentElement,
    ).toHaveTextContent('AI + NocoBase');
    // Name and version share one line: the name truncates, the version always shows whole.
    const name = screen.getByText('Default Template');
    const version = screen.getByText('v0.0.0');
    expect(name).toHaveClass('truncate');
    expect(version).toHaveClass('shrink-0');
    expect(name.parentElement).toBe(version.parentElement);
    // shadcn's edge rail, with a translated label in place of its built-in one.
    expect(
      screen.getByRole('button', { name: 'Expand or collapse navigation' }),
    ).toHaveAttribute('title', 'Expand or collapse navigation');
    expect(
      await screen.findByRole('heading', { name: 'App client is ready' }),
    ).toBeVisible();
  });

  it('counts the mail waiting to be claimed on Channels while folded, and beside its entry once open', async () => {
    const support = createRoute(
      'support',
      '/support',
      'required',
      HomePage,
      'application',
      'Support',
    );
    renderApplication('/', true, [
      {
        ...support,
        // A group: no page and no path of its own, as the Support section is declared.
        path: '',
        componentLoader: undefined,
        children: [
          createRoute(
            'pendingMail',
            '/pending-mail',
            'required',
            HomePage,
            'application',
            'Pending mail',
          ),
        ],
      },
    ]);
    // The shell renders without the application's locales: the group is named by its key.
    const channels = await screen.findByRole('button', {
      name: 'navigation.channels · 3',
    });
    expect(screen.queryByRole('link', { name: /Pending mail/ })).toBeNull();
    await userEvent.setup().click(channels);
    expect(
      await screen.findByRole('link', { name: 'Pending mail · 3' }),
    ).toBeVisible();
    // Open, the count is the entry's alone.
    expect(
      screen.getByRole('button', { name: 'navigation.channels' }),
    ).toBeVisible();
  });

  it('leaves out Mail and Forms while off with nothing waiting, and keeps them while on or something waits', async () => {
    const support = createRoute(
      'support',
      '/support',
      'required',
      HomePage,
      'application',
      'Support',
    );
    const channels = (answers: Readonly<Record<string, unknown>>) => {
      renderApplication(
        '/',
        true,
        [
          {
            ...support,
            path: '',
            componentLoader: undefined,
            children: [
              createRoute(
                'pendingMail',
                '/pending-mail',
                'required',
                HomePage,
                'application',
                'Pending mail',
              ),
              createRoute(
                'formRequests',
                '/form-requests',
                'required',
                HomePage,
                'application',
                'Forms',
              ),
            ],
          },
        ],
        { answers },
      );
    };
    const user = userEvent.setup();

    // No mailbox receives and no mail waits; the web form is on.
    channels({
      pendingMail: { data: [], meta: { total: 0 } },
      'pendingMail/mailboxes': {
        data: [{ id: 'm1', address: 'a@b.c', displayName: '', enabled: false }],
      },
      'formRequests/channel': { data: { enabled: true } },
    });
    await user.click(
      await screen.findByRole('button', { name: 'navigation.channels' }),
    );
    expect(await screen.findByRole('link', { name: 'Forms' })).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: /Pending mail/ })).toBeNull(),
    );
    cleanup();

    // The web form is off with nothing waiting; mail waits though no mailbox receives.
    channels({
      pendingMail: { data: [], meta: { total: 2 } },
      'pendingMail/mailboxes': { data: [] },
      'formRequests/channel': { data: { enabled: false } },
    });
    await user.click(
      await screen.findByRole('button', { name: 'navigation.channels · 2' }),
    );
    expect(
      await screen.findByRole('link', { name: 'Pending mail · 2' }),
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Forms' })).toBeNull(),
    );
  });

  it('counts my unfinished tickets beside My tickets', async () => {
    renderApplication('/', true, [
      createRoute(
        'myTickets',
        '/my-tickets',
        'required',
        HomePage,
        'application',
        'My tickets',
      ),
    ]);
    expect(
      await screen.findByRole('link', { name: 'My tickets · 7' }),
    ).toBeVisible();
  });

  it('reads the counts again on moving to another page only once they are no longer fresh', async () => {
    const request = renderApplication('/', true, [
      createRoute(
        'myTickets',
        '/my-tickets',
        'required',
        HomePage,
        'application',
        'My tickets',
      ),
    ]);
    const countReads = () =>
      request.mock.calls.filter(
        ([options]) =>
          (options as { path: string }).path === 'supportNavigationCounts',
      ).length;
    const user = userEvent.setup();
    const myTickets = await screen.findByRole('link', {
      name: 'My tickets · 7',
    });
    expect(countReads()).toBe(1);
    // Moving straight on, as a redirect does, reads nothing: the counts were just read.
    await user.click(myTickets);
    await screen.findByRole('heading', { name: 'App client is ready' });
    expect(countReads()).toBe(1);
    // Later, the next page reads them again.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 11_000);
    await user.click(screen.getByRole('link', { name: 'Home' }));
    await waitFor(() => expect(countReads()).toBe(2));
  });

  it('reads again only the counts a change touches: a task changing reads no ticket count', async () => {
    const request = renderApplication('/', true, [
      createRoute(
        'myTickets',
        '/my-tickets',
        'required',
        HomePage,
        'application',
        'My tickets',
      ),
    ]);
    const countReads = () =>
      request.mock.calls
        .map(([options]) => options as { path: string; query?: any })
        .filter((options) => options.path === 'supportNavigationCounts')
        .map((options) => String(options.query?.names));
    await screen.findByRole('link', { name: 'My tickets · 7' });
    expect(countReads()).toHaveLength(1);

    await request.announce('support:tasks', { ids: ['task-1'] });
    await waitFor(() => expect(countReads()).toHaveLength(2));
    expect(countReads()[1]).toBe('tasks');
    // The tickets' counts stay as they were read.
    expect(screen.getByRole('link', { name: 'My tickets · 7' })).toBeVisible();

    await request.announce('support:tickets', { ids: ['ticket-1'] });
    await waitFor(() => expect(countReads()).toHaveLength(3));
    expect(countReads()[2]!.split(',').sort()).toEqual(
      [
        'myTickets',
        'tickets-awaitingReply',
        'tickets-breached',
        'tickets-unassigned',
        'tickets-warning',
      ].sort(),
    );
  });

  it('counts the open knowledge gaps beside their own entry', async () => {
    renderApplication('/', true, [
      createRoute(
        'knowledgeGaps',
        '/knowledge-gaps',
        'required',
        HomePage,
        'application',
        'Knowledge gaps',
      ),
    ]);
    expect(
      await screen.findByRole('link', { name: 'Knowledge gaps · 2' }),
    ).toBeVisible();
  });

  it('renders no Settings entry in the header, and no Inbox button without the application’s provider', async () => {
    renderApplication('/', true);
    await screen.findByRole('heading', { name: 'App client is ready' });
    expect(
      screen.queryByRole('link', { name: 'Settings' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /inbox/i }),
    ).not.toBeInTheDocument();
  });

  it('mounts no System settings page when system settings are disabled', async () => {
    const settingsPage = {
      ...createRoute(
        'settingsUsers',
        '/settings/users',
        'required',
        () => <h2>Users settings</h2>,
        'application',
        'Users',
      ),
      surface: 'systemSettings' as const,
    };
    renderApplication('/settings/users', true, [settingsPage], {
      config: { systemSettings: { enabled: false } },
    });
    // Not found, so the application leads home, with no settings entry on the way.
    expect(
      await screen.findByRole('heading', { name: 'App client is ready' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: 'Users settings' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'System settings' }),
    ).not.toBeInTheDocument();
  });

  it('renders nested pages through manual outlets and selects the nearest menu ancestor', async () => {
    const child = createRoute('detail', '/orders/42', 'required', () => (
      <h3>Order detail</h3>
    ));
    const parent = {
      ...createRoute('orders', '/orders', 'required', () => (
        <>
          <h2>Orders layout</h2>
          <Outlet />
        </>
      )),
      navigation: { title: 'Orders' },
      children: [child],
    };
    renderApplication('/orders/42', true, [parent]);
    expect(await screen.findByText('Order detail')).toBeVisible();
    expect(screen.getByText('Orders layout')).toBeVisible();
    expect(
      within(sidebar())
        .getByRole('link', { name: 'Orders' })
        .querySelector('svg'),
    ).toBeNull();
    expect(
      within(sidebar()).getByRole('link', { name: 'Orders' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('keeps a parent page link clickable independently of its menu disclosure', async () => {
    const child = {
      ...createRoute('reports', '/orders/reports', 'required', () => (
        <h3>Reports page</h3>
      )),
      navigation: { title: 'Reports' },
    };
    const parent = {
      ...createRoute('orders', '/orders', 'required', () => (
        <>
          <h2>Orders layout</h2>
          <Outlet />
        </>
      )),
      navigation: { title: 'Orders' },
      children: [child],
    };
    renderApplication('/orders', true, [parent]);
    expect(await findSidebarLink('Orders')).toHaveAttribute('href', '/orders');
    const toggle = screen.getByRole('button', { name: 'Orders' });
    fireEvent.click(toggle);
    expect(
      within(sidebar()).queryByRole('link', { name: 'Reports' }),
    ).not.toBeInTheDocument();
    expect(
      within(sidebar()).getByRole('link', { name: 'Orders' }),
    ).toBeVisible();
    fireEvent.click(toggle);
    fireEvent.click(within(sidebar()).getByRole('link', { name: 'Reports' }));
    expect(await screen.findByText('Reports page')).toBeVisible();
    expect(screen.getByText('Orders layout')).toBeVisible();
  });

  it('collapses and expands the desktop navigation', async () => {
    renderApplication('/', true);

    const sidebar = await screen.findByRole('complementary', {
      name: 'Application navigation',
    });

    // The toggle writes the shared sidebar preference, an external store the shell only re-renders from once its
    // subscription effect has run; after a lazily loaded mount that effect can still be pending when the click lands,
    // so the collapsed shell is awaited rather than read synchronously.
    fireEvent.click(
      screen.getByRole('button', { name: 'Collapse navigation' }),
    );
    await waitFor(() =>
      expect(sidebar.closest('[data-state]')).toHaveAttribute(
        'data-state',
        'collapsed',
      ),
    );
    expect(
      await screen.findByRole('button', { name: 'Expand navigation' }),
    ).toHaveAttribute('aria-pressed', 'true');
    // The footer keeps only its shield; focusing it shows the slogan, the application's name and its version.
    const footerIcon = screen.getByRole('img', {
      name: 'AI + NocoBase Build reliable business systems Default Template v0.0.0',
    });
    act(() => footerIcon.focus());
    expect(
      await screen.findByText('Default Template v0.0.0', {
        selector: '[data-slot="tooltip-content"] span',
      }),
    ).toBeVisible();
    expect(
      screen.getByText('AI + NocoBase', {
        selector: '[data-slot="tooltip-content"] span',
      }),
    ).toBeVisible();
    expect(
      screen.getByText('Build reliable business systems', {
        selector: '[data-slot="tooltip-content"] span',
      }),
    ).toBeVisible();

    // The edge rail switches the mode back.
    fireEvent.click(
      screen.getByRole('button', { name: 'Expand or collapse navigation' }),
    );
    await waitFor(() =>
      expect(sidebar.closest('[data-state]')).toHaveAttribute(
        'data-state',
        'expanded',
      ),
    );
    expect(
      screen.queryByRole('img', { name: /AI \+ NocoBase/ }),
    ).not.toBeInTheDocument();
  });

  it('opens and closes the mobile navigation without changing the route', async () => {
    vi.stubGlobal('innerWidth', 390);
    vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    renderApplication('/', true);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Open navigation' }),
    );
    const drawer = await screen.findByRole('dialog', {
      name: 'Application navigation',
    });
    expect(drawer).toBeVisible();
    // Application change: the footer names the application beside its version, not the template it came from.
    expect(within(drawer).getByText('Default Template')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Close navigation' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Application navigation' }),
      ).toBeNull(),
    );
  });

  it('lets a signed-in customer read the help center, and sends them to the portal from other optional pages', async () => {
    const pages = [
      createRoute('help', '/help', 'optional', () => <p>Help center</p>),
      createRoute('device', '/device', 'optional', () => <p>Device page</p>),
      createRoute('portalHome', '/portal/tickets/mine', 'required', () => (
        <p>Portal home</p>
      )),
    ];
    renderApplication('/help', true, pages, { customer: true });
    expect(await screen.findByText('Help center')).toBeVisible();
    cleanup();

    renderApplication('/device', true, pages, { customer: true });
    await waitFor(() =>
      expect(screen.queryByText('Device page')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText('Help center')).not.toBeInTheDocument();
  });

  it('keeps guest pages outside the application shell', async () => {
    renderApplication('/login', false, [
      createRoute('login', '/login', 'guest', GuestPage),
    ]);

    expect(await screen.findByText('Guest login page')).toBeVisible();
    expect(
      screen.queryByRole('navigation', { name: 'Application navigation' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Theme' }),
    ).not.toBeInTheDocument();
  });

  it('redirects a signed-out visitor from a standalone page to sign in', async () => {
    const route = standaloneReport();
    renderApplication('/report?format=print', false, [
      route,
      createRoute('login', '/login', 'guest', () => {
        const { pathname, search } = useLocation();
        return <p>{pathname + search}</p>;
      }),
    ]);

    expect(await screen.findByText(/^\/login\?/)).toHaveTextContent(
      encodeURIComponent('/report?format=print'),
    );
    expect(route.componentLoader).not.toHaveBeenCalled();
  });

  it('denies access to a protected standalone page before loading it', async () => {
    const route = standaloneReport();
    renderApplication('/report', true, [route], {
      authorization: { can: async () => false },
    });

    expect(
      await screen.findByRole('heading', { name: 'Access denied' }),
    ).toBeVisible();
    expect(route.componentLoader).not.toHaveBeenCalled();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });

  it('shows the standalone page and restores the application shell on an ordinary route', async () => {
    const route = standaloneReport();
    renderApplication('/report', true, [route], {
      authorization: { can: async () => true },
    });

    expect(
      await screen.findByRole('heading', { name: 'Print report' }),
    ).toBeVisible();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('complementary', { name: 'Application navigation' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Back to home' }));
    expect(await screen.findByText('App client is ready')).toBeVisible();
    expect(screen.getByRole('banner')).toBeVisible();
    expect(
      screen.getByRole('complementary', { name: 'Application navigation' }),
    ).toBeVisible();
  });

  it('lets a child page of a standalone page go back without the application shell', async () => {
    const parent = standaloneReport();
    const child = {
      ...createRoute('report-detail', '/report/detail', 'required', () => (
        <>
          <h2>Report detail</h2>
          <BackButton />
        </>
      )),
      layout: 'none' as const,
    };
    const page = {
      ...parent,
      componentLoader: async () => ({
        default: () => (
          <>
            <h2>Print report</h2>
            <Outlet />
          </>
        ),
      }),
      children: [child],
    };
    renderApplication('/report/detail', true, [page], {
      authorization: { can: async () => true },
    });

    const back = await screen.findByRole('link', { name: 'Back' });
    expect(
      screen.getByRole('heading', { name: 'Report detail' }),
    ).toBeVisible();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('complementary', { name: 'Application navigation' }),
    ).not.toBeInTheDocument();
    fireEvent.click(back);
    expect(
      await screen.findByRole('heading', { name: 'Print report' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: 'Report detail' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });
});

function standaloneReport() {
  const report = createRoute('report', '/report', 'required', () => (
    <>
      <h2>Print report</h2>
      <Link to='/'>Back to home</Link>
    </>
  ));
  return {
    ...report,
    layout: 'none' as const,
    authz: { resource: { type: 'page', id: 'report' }, action: 'access' },
    componentLoader: vi.fn(report.componentLoader),
  };
}

function renderApplication(
  initialEntry: string,
  authenticated: boolean,
  routes: readonly AppClientRegisteredRoute[] = [],
  options: {
    readonly authorization?: Pick<AuthorizationClient, 'can'>;
    /** Signed in as a customer of the portal. */
    readonly customer?: boolean;
    /** Answers by path, ahead of the ones below. */
    readonly answers?: Readonly<Record<string, unknown>>;
    /** The `client` section of config.yml. */
    readonly config?: Record<string, unknown>;
  } = {},
): ReturnType<typeof vi.fn> {
  const clientRoutes = [
    createRoute('home', '/', 'required', HomePage, 'application'),
    ...routes,
  ];
  const authClient = createTestAuthClient(authenticated);
  const authorizationClient = new AuthorizationClient({
    request: vi.fn(),
  } as never);
  vi.spyOn(authorizationClient, 'can').mockImplementation(
    (request) => options.authorization?.can(request) ?? Promise.resolve(true),
  );
  const answer = (
    path: string,
    query?: Readonly<Record<string, unknown>>,
  ): unknown =>
    options.answers && path in options.answers
      ? options.answers[path]
      : path === 'approvals'
        ? { data: [], meta: { total: 0 } }
        : // Pending mail's count, beside its entry in the sidebar.
          path === 'pendingMail'
          ? { data: [], meta: { total: 3 } }
          : // The tickets' counts: my unfinished tickets, and All tickets' views of work.
            path === 'tickets'
            ? {
                data: [],
                meta: { total: query?.view === 'mine' ? 7 : 0 },
              }
            : // Tasks' count: my tasks still to do.
              path === 'tasks'
              ? { data: [], meta: { total: 0 } }
              : // The group channels in use, each entry's count beside it: none here.
                path === 'supportImGroups/channels'
                ? { data: [] }
                : // Web form requests waiting, beside its entry: none.
                  path === 'formRequests'
                  ? { data: [], meta: { total: 0 } }
                  : path === 'portal/session'
                    ? { data: { portal: options.customer ?? false } }
                    : // What the knowledge base could not answer and nobody has settled, beside its entry.
                      path === 'supportKnowledgeGaps'
                      ? { data: [], meta: { total: 2 } }
                      : {
                          data: {
                            fallback: false,
                            locale: 'en-US',
                            requestedLocale: 'en-US',
                          },
                        };
  const apiClient = {
    // Everything asked of the API here is the locale sync.
    request: vi
      .fn()
      .mockImplementation(
        ({
          path,
          query,
        }: {
          path: string;
          query?: Readonly<Record<string, unknown>>;
        }) =>
          Promise.resolve(
            // The sidebar's counts, each answered as its own list, as the server reads them.
            path === 'supportNavigationCounts' &&
              !(options.answers && path in options.answers)
              ? {
                  data: Object.fromEntries(
                    String(query?.names ?? '')
                      .split(',')
                      .filter(Boolean)
                      .flatMap((name) => {
                        const source =
                          NAVIGATION_COUNTS[name as NavigationCountName];
                        const total = (
                          answer(source.path, source.query) as {
                            meta?: { total?: unknown };
                          }
                        )?.meta?.total;
                        return typeof total === 'number' ? [[name, total]] : [];
                      }),
                  ),
                }
              : answer(path, query),
          ),
      ),
  };
  // The inbox count's refresh subscribes to realtime; no connection in this shell test.
  const watchers = new Map<
    string,
    { onEvent: (event: { payload: unknown }) => void }
  >();
  const realtimeClient = {
    state: 'idle',
    reconnect: vi.fn(),
    onStateChange: () => () => {},
    watch: vi.fn(
      (
        topic: string,
        watcher: { onEvent: (event: { payload: unknown }) => void },
      ) => {
        watchers.set(topic, watcher);
        return { close: vi.fn() };
      },
    ),
    subscribe: vi.fn(() => vi.fn()),
    onOpen: vi.fn(() => vi.fn()),
  };
  const registered = new Map<unknown, unknown>([
    [apiClientToken, apiClient],
    [authenticationClientToken, authClient],
    [authorizationClientToken, authorizationClient],
    [realtimeClientToken, realtimeClient],
  ]);
  const app = {
    config: createAppClientConfig({ rawConfig: options.config ?? {} }),
    runtime: { headerActions: [], routes: clientRoutes },
    services: {
      has: (token: unknown) => registered.has(token),
      resolveIfCreated: (token: unknown) => registered.get(token),
      resolve: (token: unknown) => {
        if (registered.has(token)) return registered.get(token);
        throw new Error(`Unexpected service token: ${String(token)}`);
      },
    },
  } as unknown as ClientApplication;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <ClientApplicationContext.Provider value={app}>
      <QueryClientProvider client={queryClient}>
        <AuthenticationProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <AppThemeProvider>
              <SidebarPreferenceProvider
                value={createAppSidebarPreferenceStore('/main')}
              >
                <NavigationGuardProvider>
                  <AppRouter clientRoutes={clientRoutes} />
                </NavigationGuardProvider>
              </SidebarPreferenceProvider>
            </AppThemeProvider>
          </MemoryRouter>
        </AuthenticationProvider>
      </QueryClientProvider>
    </ClientApplicationContext.Provider>,
  );
  // The API's requests, and a way to announce a change on a realtime topic as the server does.
  return Object.assign(apiClient.request, {
    announce: (topic: string, payload: unknown) =>
      act(() => watchers.get(topic)?.onEvent({ payload })),
  });
}

function createTestAuthClient(authenticated: boolean) {
  return {
    getSession: vi.fn().mockResolvedValue({
      data: authenticated
        ? {
            session: { id: 'session-1' },
            user: {
              email: 'alice@example.com',
              id: '1',
              image: null,
              name: 'Alice',
            },
          }
        : null,
    }),
    signOut: vi.fn().mockResolvedValue({ data: null }),
  };
}

function createRoute(
  name: string,
  path: string,
  auth: AppClientRegisteredRoute['auth'],
  Component: ComponentType,
  source: AppClientRegisteredRoute['source'] = 'plugin',
  navigationTitle?: string,
  protectedRoute: boolean = false,
): AppClientRegisteredRoute {
  const packageName =
    source === 'application'
      ? '@nocobase/app-template-default'
      : '@nocobase/app-plugin-test';
  return {
    auth,
    ...(name === 'home' ? { navigation: { title: 'Home' } } : {}),
    componentLoader: async () => ({ default: Component }),
    id: `${packageName}:${name}`,
    name,
    packageName,
    path,
    source,
    ...(navigationTitle ? { navigation: { title: navigationTitle } } : {}),
    ...(protectedRoute
      ? { authz: { resource: { type: 'page', id: name }, action: 'access' } }
      : { authz: 'skip' as const }),
  };
}

function HomePage(): ReactElement {
  return <h2>App client is ready</h2>;
}

function GuestPage(): ReactElement {
  return <div>Guest login page</div>;
}
