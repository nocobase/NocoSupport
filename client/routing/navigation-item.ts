import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';

export interface RouteNavigationItem {
  /** Begin a separate sidebar group before this entry. */
  readonly startGroup?: boolean;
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
  /**
   * Application addition (`.agents/rules/shell.md`): a section whose heading folds and opens it; the value is how it
   * first shows on each visit, an open one staying folded once this browser folded it.
   */
  readonly fold?: 'open' | 'closed';
  readonly route: AppClientRegisteredRoute;
  readonly children: readonly RouteNavigationItem[];
}

export function routeKey(route: AppClientRegisteredRoute): string {
  return `${route.packageName}:${route.path}:${route.id}`;
}
