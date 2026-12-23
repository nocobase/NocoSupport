import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import {
  buildRouteSidebarNavigation,
  collapseRouteSidebars,
  findActiveRouteSidebar,
  routeKey,
} from '../../client/routing/route-navigation.js';
import { renderRouteTree } from '../../client/routing/route-tree.tsx';

// A route with its own sidebar (`route.sidebar`, the approvals plugin's center): one entry of the main menu, its
// children in its own sidebar, its optional entries left out there, and the group heading its lists adding no route that
// would match the center's own address.

const page = (
  name: string,
  path: string,
  extra: Partial<AppClientRegisteredRoute> = {},
): AppClientRegisteredRoute => ({
  name,
  id: `test:${name}`,
  path,
  auth: 'required',
  packageName: 'test',
  source: 'plugin',
  navigation: { title: name },
  componentLoader: async () => ({ default: () => null }),
  ...extra,
});

const center = page('center', '/center', {
  sidebar: { primaryAction: { routeId: 'test:new' } },
  children: [
    {
      ...page('lists', '/center'),
      componentLoader: undefined,
      children: [
        page('pending', '/center/pending'),
        page('mine', '/center/mine'),
      ],
    },
    page('new', '/center/new', {
      navigation: { title: 'new', visibility: 'optional' },
    }),
    page('document', '/center/:id', { navigation: undefined }),
  ],
});

describe('route sidebars', () => {
  it('lists a route with its own sidebar as one entry of the main menu', () => {
    const collapsed = collapseRouteSidebars([
      {
        route: center,
        children: [{ route: page('pending', '/center/pending'), children: [] }],
      },
      { route: page('home', '/'), children: [] },
    ]);
    expect(
      collapsed.map(({ route, children }) => [route.id, children]),
    ).toEqual([
      ['test:center', []],
      ['test:home', []],
    ]);
  });

  it('is the sidebar of every page below it, and lists its children without the optional ones', () => {
    expect(findActiveRouteSidebar([center], '/center/42')?.id).toBe(
      'test:center',
    );
    expect(findActiveRouteSidebar([center], '/elsewhere')).toBeUndefined();
    const items = buildRouteSidebarNavigation(center, new Set(), [center]);
    expect(
      items.map(({ route, children }) => [
        route.id,
        children.map((child) => child.route.id),
      ]),
    ).toEqual([['test:lists', ['test:pending', 'test:mine']]]);
    // A viewer who may not open the center sees nothing in its sidebar.
    expect(
      buildRouteSidebarNavigation(center, new Set([routeKey(center)]), [
        center,
      ]),
    ).toEqual([]);
  });

  it('adds no route for a group heading lists at its parent address, so the parent page sees nothing asked below it', () => {
    const [root] = renderRouteTree([center]) as ReactElement<{
      path: string;
      children: ReactElement<{ path: string }>[];
    }>[];
    expect(root.props.path).toBe('/center');
    expect(root.props.children.map((child) => child.props.path)).toEqual([
      'pending',
      'mine',
      'new',
      ':id',
    ]);
  });
});
