import {
  routeKey,
  type RouteNavigationItem as FrameworkNavigationItem,
} from '@nocobase/app-client';

export { routeKey };

/** The framework's menu entry with what this application's sidebar adds to it. */
export interface RouteNavigationItem extends FrameworkNavigationItem {
  /**
   * Application addition (`.agents/rules/shell.md`): the URL this entry stands for, for an entry of the navigation
   * transform that is one value of a route's parameter (`/tickets/mine` of `/tickets/:view`), which no route key tells.
   */
  readonly activePath?: string;
  /** With `activePath`: the query it stands for as well, ahead of an entry of the same URL without one. */
  readonly activeSearch?: Readonly<Record<string, string>>;
  /**
   * Application addition (`.agents/rules/shell.md`): a section whose heading folds and opens it, or an entry with
   * children under it (All tickets); the value is how it first shows on each visit, an open one staying folded once
   * this browser folded it.
   */
  readonly fold?: 'open' | 'closed';
  readonly children: readonly RouteNavigationItem[];
}
