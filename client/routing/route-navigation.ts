import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import {
  useAuthorizationRevision,
  useAuthorizationClient,
  type AuthorizationRequirement,
} from '@nocobase/app-plugin-authorization/client';
import { useEffect, useMemo, useState } from 'react';
import { matchPath, matchRoutes, type RouteObject } from 'react-router';

import { EMPTY_ARRAY } from '#lib/constants';
import { transformNavigation } from '#lib/navigation-transform';

export interface RouteNavigationItem {
  /** Route keys represented by a single sidebar entry whose content uses tabs. */
  readonly activeRouteKeys?: readonly string[];
  /**
   * Application addition (`.agents/rules/shell.md`): the URL this entry stands for, for an entry of the navigation
   * transform that is one value of a route's parameter (`/tickets/mine` of `/tickets/:view`), which no route key tells.
   */
  readonly activePath?: string;
  /** With `activePath`: the query it stands for as well, ahead of an entry of the same URL without one. */
  readonly activeSearch?: Readonly<Record<string, string>>;
  readonly section?: boolean;
  /** Application addition (`.agents/rules/shell.md`): a section that opens at a click, and stays as it was left. */
  readonly foldedByDefault?: boolean;
  /** Application addition (`.agents/rules/shell.md`): a sub-menu open from the start, which can still be closed. */
  readonly openByDefault?: boolean;
  readonly route: AppClientRegisteredRoute;
  readonly children: readonly RouteNavigationItem[];
}

export function buildRouteNavigation(
  routes: readonly AppClientRegisteredRoute[],
  denied: ReadonlySet<string>,
): RouteNavigationItem[] {
  return transformNavigation(visibleRouteNavigation(routes, denied));
}

function visibleRouteNavigation(
  routes: readonly AppClientRegisteredRoute[],
  denied: ReadonlySet<string>,
): RouteNavigationItem[] {
  return routes.flatMap((route) => {
    if (denied.has(routeKey(route))) return [];
    const children = visibleRouteNavigation(
      route.children ?? EMPTY_ARRAY,
      denied,
    );
    return route.navigation && (route.componentLoader || children.length)
      ? [{ route, children }]
      : children;
  });
}

export function selectedNavigationId(
  routes: readonly AppClientRegisteredRoute[],
  pathname: string,
  denied: ReadonlySet<string> = new Set(),
  search = '',
  /** What the layout does to its menu besides (`AppNavigationItemsContext`). */
  extend: (
    items: readonly RouteNavigationItem[],
  ) => readonly RouteNavigationItem[] = (items) => items,
): string | undefined {
  const matches = matchRouteTree(routes, pathname);
  const items = extend(buildRouteNavigation(routes, denied));
  const params = new URLSearchParams(search);
  const filtered = (
    nodes: readonly RouteNavigationItem[],
  ): AppClientRegisteredRoute | undefined => {
    for (const item of nodes) {
      if (
        item.activePath &&
        item.activeSearch &&
        matchPath({ path: item.activePath, end: false }, pathname) &&
        Object.entries(item.activeSearch).every(
          ([name, value]) => params.get(name) === value,
        )
      )
        return item.route;
      const child = filtered(item.children);
      if (child) return child;
    }
    return undefined;
  };
  const represented = (
    nodes: readonly RouteNavigationItem[],
  ): AppClientRegisteredRoute | undefined => {
    for (const item of nodes) {
      if (
        item.activePath &&
        !item.activeSearch &&
        matchPath({ path: item.activePath, end: false }, pathname)
      )
        return item.route;
      if (
        item.activeRouteKeys?.some((key) =>
          matches?.some(({ route }) => routeKey(route) === key),
        )
      )
        return item.route;
      const child = represented(item.children);
      if (child) return child;
    }
    return undefined;
  };
  const active = filtered(items) ?? represented(items);
  if (active) return routeKey(active);
  const pages = navigationPages(items);
  const visible = new Set(pages.map(routeKey));
  const selected =
    matches
      ?.map(({ route }) => route)
      .reverse()
      .find(
        (route) =>
          route.componentLoader &&
          route.navigation &&
          visible.has(routeKey(route)),
      ) ??
    (matches
      ? undefined
      : pages
          .filter((route) =>
            matchPath({ path: route.path, end: false }, pathname),
          )
          .sort((a, b) => b.path.length - a.path.length)[0]);
  return selected ? routeKey(selected) : undefined;
}

function navigationPages(
  items: readonly RouteNavigationItem[],
): AppClientRegisteredRoute[] {
  return items.flatMap(({ route, children }) => [
    ...(route.componentLoader ? [route] : []),
    ...navigationPages(children),
  ]);
}

export function useRouteNavigation(
  routes: readonly AppClientRegisteredRoute[],
) {
  const client = useAuthorizationClient();
  // Recheck mounted menus after session or realtime permission invalidation.
  const revision = useAuthorizationRevision();
  const guards = useMemo(() => {
    const collect = (
      nodes: readonly AppClientRegisteredRoute[],
    ): { id: string; check: AuthorizationRequirement }[] =>
      // `unrestricted` pages are checked like any other: hidden unless the snapshot is unrestricted.
      nodes.flatMap((route) => [
        ...(route.componentLoader && route.authz !== 'skip'
          ? [{ id: routeKey(route), check: route.authz }]
          : []),
        ...collect(route.children ?? EMPTY_ARRAY),
      ]);
    return collect(routes);
  }, [routes]);
  const [result, setResult] = useState<{
    client: typeof client;
    guards: typeof guards;
    revision: number;
    denied: ReadonlySet<string>;
  }>();
  useEffect(() => {
    if (!guards.length) return;
    let active = true;
    void Promise.all(
      guards.map(async ({ id, check }) => {
        try {
          return (await client.can(check)) ? undefined : id;
        } catch {
          return id;
        }
      }),
    ).then((ids) => {
      if (active)
        setResult({
          client,
          guards,
          revision,
          denied: new Set(ids.filter((id) => id !== undefined)),
        });
    });
    return () => {
      active = false;
    };
  }, [client, guards, revision]);
  const loading = Boolean(
    guards.length &&
    (result?.client !== client ||
      result.guards !== guards ||
      result.revision !== revision),
  );
  const denied = guards.length
    ? (result?.denied ?? new Set<string>())
    : new Set<string>();
  return {
    loading,
    items: loading ? [] : buildRouteNavigation(routes, denied),
    denied,
  };
}

export function matchRouteTree(
  routes: readonly AppClientRegisteredRoute[],
  pathname: string,
) {
  const toMatch = (nodes: readonly AppClientRegisteredRoute[]): RouteObject[] =>
    nodes.map((route) => ({
      path: route.path,
      handle: route,
      children: toMatch(route.children ?? EMPTY_ARRAY),
    }));
  return matchRoutes(toMatch(routes), pathname)?.map((match) => ({
    ...match,
    route: match.route.handle as AppClientRegisteredRoute,
  }));
}

export function routeKey(route: AppClientRegisteredRoute): string {
  return `${route.packageName}:${route.path}:${route.id}`;
}
