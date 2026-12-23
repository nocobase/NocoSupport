import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import type { ReactElement } from 'react';
import { Outlet, Route } from 'react-router';

import { EMPTY_ARRAY } from '#lib/constants';

import {
  childRouteParentPath,
  relativeRoutePath,
  routeKey,
} from './route-navigation.js';
import { ClientRoute } from './client-route.js';

/** Groups pass children through; pages deliberately own their Outlet placement. */
export function renderRouteTree(
  routes: readonly AppClientRegisteredRoute[],
  parentPath = '',
): ReactElement[] {
  return routes.flatMap((route) =>
    // Application change (`.agents/rules/shell.md`): a group with no page that only heads entries in a menu, at its
    // parent's own path (the approval center's lists), adds no route of its own. As a route it would match the
    // parent's address as an empty child, so the parent's page could never tell that nothing below it was asked for
    // (the center's redirect to its first list).
    parentPath &&
    !route.componentLoader &&
    relativeRoutePath(route, parentPath) === ''
      ? renderRouteTree(route.children ?? EMPTY_ARRAY, parentPath)
      : [renderRoute(route, parentPath)],
  );
}

function renderRoute(
  route: AppClientRegisteredRoute,
  parentPath: string,
): ReactElement {
  return (
    <Route
      key={routeKey(route)}
      path={relativeRoutePath(route, parentPath)}
      element={
        route.componentLoader ? (
          <ClientRoute key={routeKey(route)} route={route} />
        ) : (
          <Outlet />
        )
      }
    >
      {renderRouteTree(
        route.children ?? EMPTY_ARRAY,
        childRouteParentPath(route, parentPath),
      )}
    </Route>
  );
}
