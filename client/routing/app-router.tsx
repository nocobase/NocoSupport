import {
  GuestAuthentication,
  RequiredAuthentication,
} from '@nocobase/app-plugin-authentication/client';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { useMemo, type ReactElement } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router';

import { EMPTY_ARRAY } from '#lib/constants';

import { AppLayout } from '../layouts/app-layout.js';
import { InboxNavigationBadges } from '../pages/inbox/badge.js';
import { DemoDataBannerProvider } from '../pages/support/demo-data/banner.js';
import { TicketMenuSubstatuses } from '../pages/support/tickets/menu-substatuses.js';
import { PortalLayout } from '../layouts/portal-layout.js';
import {
  PortalIdentityProvider,
  PortalOnly,
  StaffOnly,
} from './portal-identity.js';
import { HistoryTrail } from './history-trail-tracker.js';
import { renderRouteTree } from './route-tree.js';
import { StandalonePageLayout } from './standalone-page-layout.js';
import { SessionPreparation } from './session-preparation.js';

/** The top-level route group of the customer portal (client/routes.ts). */
const PORTAL_ROUTE = 'portal';

export interface AppRouterProps {
  readonly clientRoutes: readonly AppClientRegisteredRoute[];
}

export function AppRouter({ clientRoutes }: AppRouterProps): ReactElement {
  const routeGroups = useMemo(
    () => ({
      guest: clientRoutes.filter((route) => route.auth === 'guest'),
      optional: clientRoutes.filter((route) => route.auth === 'optional'),
      // Application change (portal design §3.1): the top-level group `portal` renders in the portal shell, every
      // other signed-in route in the staff shell. The template has one signed-in shell; customers must never see
      // the staff sidebar. Recorded in .agents/rules/shell.md.
      required: filterRouteTree(
        clientRoutes,
        (route) => route.auth === 'required',
      ).filter((route) => route.name !== PORTAL_ROUTE),
      portal: filterRouteTree(
        clientRoutes.filter((route) => route.name === PORTAL_ROUTE),
        (route) => route.auth === 'required',
      ),
    }),
    [clientRoutes],
  );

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
              {/* Application change (`.agents/rules/demo-data.md`): the demo-data banner above every staff page. */}
              <Route element={<DemoDataBannerProvider />}>
                {/* Application change (`.agents/rules/shell.md`): the sub-statuses in All tickets' menu. */}
                <Route element={<TicketMenuSubstatuses />}>
                  <Route element={<AppLayout routes={routeGroups.required} />}>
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

        <Route path='*' element={<Navigate to='/' replace />} />
      </Routes>
    </>
  );
}

/** Pure groups can span shells; a page and its descendants always share their shell. */
function filterRouteTree(
  routes: readonly AppClientRegisteredRoute[],
  predicate: (route: AppClientRegisteredRoute) => boolean,
): AppClientRegisteredRoute[] {
  return routes.flatMap((route) => {
    if (route.componentLoader) return predicate(route) ? [route] : [];
    const children = filterRouteTree(route.children ?? EMPTY_ARRAY, predicate);
    return children.length ? [{ ...route, children }] : [];
  });
}
