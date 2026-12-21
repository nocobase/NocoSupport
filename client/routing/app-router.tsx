import {
  GuestAuthentication,
  RequiredAuthentication,
} from '@nocobase/app-plugin-authentication/client';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { useMemo, type ReactElement } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';

import { AppLayout } from '../layouts/app-layout.js';
import { InboxNavigationBadges } from '../pages/inbox/badge.js';
import { ChannelGroupsMenu } from '../pages/support/channel-groups/menu.js';
import { TicketMenuTags } from '../pages/support/tickets/menu-tags.js';
import { PortalLayout } from '../layouts/portal-layout.js';
import {
  PortalIdentityProvider,
  PortalOnly,
  StaffOnly,
} from './portal-identity.js';
import { HistoryTrail } from './history-trail-tracker.js';
import { RouteTreeProvider } from './route-context.js';
import { withSettingsShell } from './settings-shell.js';
import { filterRouteTree, matchRouteTree } from './route-navigation.js';
import { renderRouteTree } from './route-tree.js';
import { StandalonePageLayout } from './standalone-page-layout.js';
import { SessionPreparation } from './session-preparation.js';
import { SettingsRedirect } from './settings-redirect.js';
import { SETTINGS_REDIRECTS } from '#lib/settings-redirects';
import { useShellConfig } from '#lib/shell-config';

/** The top-level route group of the customer portal (client/routes.ts). */
const PORTAL_ROUTE = 'portal';
/**
 * Application change: optional pages anyone reads, a signed-in customer included, so they are not sent to the portal
 * as other optional pages are. The help center's articles are the same for everyone. Recorded in .agents/rules/shell.md.
 */
const OPEN_TO_CUSTOMERS = new Set(['help', 'helpArticle']);

export interface AppRouterProps {
  readonly clientRoutes: readonly AppClientRegisteredRoute[];
}

function hasStandaloneRoutes(
  routes: readonly AppClientRegisteredRoute[],
): boolean {
  return routes.some(
    (route) =>
      route.layout === 'none' ||
      (route.children && hasStandaloneRoutes(route.children)),
  );
}

function RequiredPageLayout({
  routes,
}: {
  readonly routes: readonly AppClientRegisteredRoute[];
}): ReactElement {
  const { pathname } = useLocation();
  // Select the layout from the same route tree that renders the pages, preserving match priority across layouts.
  const standalone = matchRouteTree(routes, pathname)?.some(
    ({ route }) => route.componentLoader && route.layout === 'none',
  );
  // Pages without the application layout still know the route tree, so a child page can find its parent (`BackButton`).
  return standalone ? (
    <RouteTreeProvider routes={routes}>
      <StandalonePageLayout />
    </RouteTreeProvider>
  ) : (
    <AppLayout routes={routes} />
  );
}

export function AppRouter({ clientRoutes }: AppRouterProps): ReactElement {
  // `client.systemSettings.enabled: false` mounts no System settings page, so `/settings` is not found.
  const settingsEnabled = useShellConfig().systemSettings.enabled;
  const routeGroups = useMemo(() => {
    // Settings pages render in the same shell, under the application's own Settings group.
    const mounted = settingsEnabled
      ? clientRoutes
      : clientRoutes.filter((route) => route.surface !== 'systemSettings');
    const routes = withSettingsShell(mounted);
    // Application change (portal design §3.1): the top-level group `portal` renders in the portal shell, every
    // other signed-in route in the staff shell. The template has one signed-in shell; customers must never see
    // the staff sidebar. Recorded in .agents/rules/shell.md.
    const required = filterRouteTree(
      routes,
      (route) => route.auth === 'required',
    ).filter((route) => route.name !== PORTAL_ROUTE);
    return {
      guest: routes.filter((route) => route.auth === 'guest'),
      optional: routes.filter(
        (route) =>
          route.auth === 'optional' && !OPEN_TO_CUSTOMERS.has(route.name),
      ),
      open: routes.filter(
        (route) =>
          route.auth === 'optional' && OPEN_TO_CUSTOMERS.has(route.name),
      ),
      required,
      hasStandalone: hasStandaloneRoutes(required),
      hasSystemSettings: mounted.some(
        (route) => route.surface === 'systemSettings',
      ),
      portal: filterRouteTree(
        routes.filter((route) => route.name === PORTAL_ROUTE),
        (route) => route.auth === 'required',
      ),
    };
  }, [clientRoutes, settingsEnabled]);

  return (
    <>
      {/* Application change (`.agents/rules/shell.md`, "Back button"): where each history entry leads. */}
      <HistoryTrail />
      <Routes>
        <Route
          element={
            <RequiredAuthentication>
              <SessionPreparation>
                <PortalIdentityProvider>
                  <Outlet />
                </PortalIdentityProvider>
              </SessionPreparation>
            </RequiredAuthentication>
          }
        >
          <Route element={<StaffOnly />}>
            {/* Application change (`.agents/rules/shell.md`): the Inbox entry's count, given to the layout's sidebar. */}
            <Route element={<InboxNavigationBadges />}>
              {/* Application change (`.agents/rules/shell.md`): the tags in All tickets' menu. */}
              <Route element={<TicketMenuTags />}>
                {/* Application change (`.agents/rules/shell.md`): only the group channels in use under Channels. */}
                <Route element={<ChannelGroupsMenu />}>
                  <Route
                    element={
                      routeGroups.hasStandalone ? (
                        <RequiredPageLayout routes={routeGroups.required} />
                      ) : (
                        <AppLayout routes={routeGroups.required} />
                      )
                    }
                  >
                    {renderRouteTree(routeGroups.required)}
                  </Route>
                </Route>
              </Route>
            </Route>
          </Route>
          <Route element={<PortalOnly />}>
            <Route element={<PortalLayout routes={routeGroups.portal} />}>
              {renderRouteTree(routeGroups.portal)}
            </Route>
          </Route>
        </Route>

        <Route
          element={
            <GuestAuthentication>
              <Outlet />
            </GuestAuthentication>
          }
        >
          <Route element={<StandalonePageLayout />}>
            {renderRouteTree(routeGroups.guest)}
          </Route>
        </Route>

        {/* A signed-in customer opening an optional page (`/device`) is sent to the portal as well. */}
        <Route
          element={
            <PortalIdentityProvider>
              <StaffOnly />
            </PortalIdentityProvider>
          }
        >
          <Route element={<StandalonePageLayout />}>
            {renderRouteTree(routeGroups.optional)}
          </Route>
        </Route>

        {/* The help center: for anyone, a signed-in customer too. */}
        <Route element={<StandalonePageLayout />}>
          {renderRouteTree(routeGroups.open)}
        </Route>

        {/* Settings pages moved under `/settings` keep their former URLs (`#lib/settings-redirects`). */}
        {routeGroups.hasSystemSettings &&
          SETTINGS_REDIRECTS.map(([from]) => (
            // `/users/*` also matches `/users` itself.
            <Route
              key={from}
              path={`${from}/*`}
              element={<SettingsRedirect />}
            />
          ))}

        <Route path='*' element={<Navigate to='/' replace />} />
      </Routes>
    </>
  );
}
