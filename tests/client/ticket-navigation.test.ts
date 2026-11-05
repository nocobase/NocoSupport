import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { describe, expect, it } from 'vitest';

import { ticketSubstatusNavigation } from '../../client/lib/navigation-transform.js';
import {
  buildRouteNavigation,
  routeKey,
  type RouteNavigationItem,
  selectedNavigationId,
} from '../../client/routing/route-navigation.js';

const page = () => Promise.resolve({ default: () => null });
const route = (values: Record<string, unknown>) =>
  ({
    packageName: 'app',
    id: String(values.name),
    auth: 'required',
    authz: 'skip',
    children: [],
    ...values,
  }) as unknown as AppClientRegisteredRoute;

const routes = [
  route({
    name: 'support',
    navigation: { title: 'navigation.support' },
    children: [
      route({
        name: 'tickets',
        path: '/tickets',
        componentLoader: page,
        navigation: { title: 'navigation.tickets' },
        children: [
          route({
            name: 'tickets-view',
            path: '/tickets/:view',
            componentLoader: page,
          }),
        ],
      }),
    ],
  }),
];

const ticketsItem = () => {
  const support = buildRouteNavigation(routes, new Set())[0];
  return support?.children[0];
};

describe('tickets in the sidebar', () => {
  it('opens every ticket itself, and unfolds to its views under headings', () => {
    const tickets = ticketsItem();
    expect(tickets?.route.path).toBe('/tickets/everything');
    expect(tickets?.route.componentLoader).toBeDefined();
    expect(
      tickets?.children.map((child) => [
        child.section ?? false,
        child.route.navigation?.title,
        child.children.length
          ? child.children.map((view) => view.route.path)
          : child.route.path,
      ]),
    ).toEqual([
      [false, 'tickets.views.unassigned', '/tickets/unassigned'],
      [false, 'tickets.views.all', '/tickets/all'],
      [
        true,
        'navigation.ticketViews.sla',
        ['/tickets/warning', '/tickets/breached'],
      ],
      [
        true,
        'navigation.ticketViews.status',
        [
          '/tickets/everything?status=pending',
          '/tickets/everything?status=paused',
          '/tickets/everything?status=done',
        ],
      ],
    ]);
  });

  it('selects the view of the URL, a ticket open over it included', () => {
    const entry = (view: string) =>
      ticketsItem()
        ?.children.flatMap((child) =>
          child.section ? child.children : [child],
        )
        .find((item) => item.route.path === `/tickets/${view}`);
    for (const [pathname, view] of [
      ['/tickets/unassigned', 'unassigned'],
      ['/tickets/breached/t-1', 'breached'],
    ] as const)
      expect(selectedNavigationId(routes, pathname)).toBe(
        routeKey(entry(view)!.route),
      );
  });

  it('selects a status by the query of its URL, and All without one', () => {
    const entry = (path: string) =>
      ticketsItem()
        ?.children.flatMap((child) =>
          child.section ? child.children : [child],
        )
        .find((item) => item.route.path === path);
    const selected = (pathname: string, search: string) =>
      selectedNavigationId(routes, pathname, new Set(), search);
    expect(selected('/tickets/everything', '?status=paused&page=2')).toBe(
      routeKey(entry('/tickets/everything?status=paused')!.route),
    );
    expect(selected('/tickets/everything/t-1', '?status=done')).toBe(
      routeKey(entry('/tickets/everything?status=done')!.route),
    );
    expect(selected('/tickets/everything', '')).toBe(
      routeKey(ticketsItem()!.route),
    );
    // A status on another view is that view's filter.
    expect(selected('/tickets/unassigned', '?status=paused')).toBe(
      routeKey(entry('/tickets/unassigned')!.route),
    );
  });

  it('lists the sub-statuses in the Status group once read, and selects by them', () => {
    const newIcon = () => null;
    const substatuses = [
      { id: 's-new', status: 'pending', label: 'New', icon: newIcon },
      { id: 's-wait', status: 'paused', label: 'Waiting on customer' },
    ] as const;
    const extend = (items: readonly RouteNavigationItem[]) =>
      ticketSubstatusNavigation(items, substatuses);
    const status = extend(
      buildRouteNavigation(routes, new Set()),
    )[0]?.children[0]?.children.find(
      (child) => child.route.name === 'tickets-group-status',
    );
    expect(
      status?.children.map((child) => [
        child.route.navigation?.title,
        child.route.path,
      ]),
    ).toEqual([
      ['New', '/tickets/everything?status=pending&substatusId=s-new'],
      [
        'Waiting on customer',
        '/tickets/everything?status=paused&substatusId=s-wait',
      ],
    ]);
    // Each with the icon it was given.
    expect(status?.children[0]?.route.navigation?.icon).toBe(newIcon);
    expect(
      selectedNavigationId(
        routes,
        '/tickets/everything/t-1',
        new Set(),
        '?status=paused&substatusId=s-wait',
        extend,
      ),
    ).toBe(routeKey(status!.children[1]!.route));

    // Until they are read, the statuses stand in.
    expect(
      ticketSubstatusNavigation(
        buildRouteNavigation(routes, new Set()),
        [],
      )[0]?.children[0]?.children.at(-1)?.children,
    ).toHaveLength(3);
  });

  it('is left out with the page denied', () => {
    const denied = new Set(['app:/tickets:tickets']);
    expect(buildRouteNavigation(routes, denied)[0]?.children ?? []).toEqual([]);
  });
});
