import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { describe, expect, it } from 'vitest';

import { ticketTagNavigation } from '../../client/lib/navigation-transform.js';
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
      [false, 'tickets.views.awaitingReply', '/tickets/awaitingReply'],
      [
        true,
        'navigation.ticketViews.sla',
        ['/tickets/breached', '/tickets/warning'],
      ],
      [
        true,
        'navigation.ticketViews.status',
        [
          '/tickets/everything?substatusId=substatus-pending',
          '/tickets/everything?substatusId=substatus-waitingCustomer',
          '/tickets/everything?substatusId=substatus-scheduled',
          '/tickets/everything?substatusId=substatus-resolved',
          '/tickets/everything?substatusId=substatus-closed',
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
    const scheduled = '/tickets/everything?substatusId=substatus-scheduled';
    expect(
      selected(
        '/tickets/everything',
        '?substatusId=substatus-scheduled&page=2',
      ),
    ).toBe(routeKey(entry(scheduled)!.route));
    expect(
      selected('/tickets/everything/t-1', '?substatusId=substatus-scheduled'),
    ).toBe(routeKey(entry(scheduled)!.route));
    expect(selected('/tickets/everything', '')).toBe(
      routeKey(ticketsItem()!.route),
    );
    // A status on another view is that view's filter.
    expect(
      selected('/tickets/unassigned', '?substatusId=substatus-scheduled'),
    ).toBe(routeKey(entry('/tickets/unassigned')!.route));
  });

  it('marks every status with its icon', () => {
    const status = ticketsItem()?.children.find(
      (child) => child.route.name === 'tickets-group-status',
    );
    expect(status?.children).toHaveLength(5);
    for (const child of status?.children ?? [])
      expect(child.route.navigation?.icon).toBeDefined();
  });

  it('adds the tags in a group folded by default, and selects by them', () => {
    const tagIcon = () => null;
    const extend = (items: readonly RouteNavigationItem[]) =>
      ticketTagNavigation(items, [
        { id: 't-1', name: 'Billing', icon: tagIcon },
        { id: 't 2', name: 'Outage' },
      ]);
    const group = extend(
      buildRouteNavigation(routes, new Set()),
    )[0]?.children[0]?.children.at(-1);
    expect(group).toMatchObject({ section: true, foldedByDefault: true });
    expect(group?.route.navigation?.title).toBe('navigation.ticketViews.tags');
    expect(
      group?.children.map((child) => [
        child.route.navigation?.title,
        child.route.path,
      ]),
    ).toEqual([
      ['Billing', '/tickets/everything?tagId=t-1'],
      ['Outage', '/tickets/everything?tagId=t%202'],
    ]);
    expect(group?.children[0]?.route.navigation?.icon).toBe(tagIcon);
    expect(
      selectedNavigationId(
        routes,
        '/tickets/everything/t-9',
        new Set(),
        '?tagId=t-1',
        extend,
      ),
    ).toBe(routeKey(group!.children[0]!.route));
    // With no tags there is no group.
    expect(
      ticketTagNavigation(
        buildRouteNavigation(routes, new Set()),
        [],
      )[0]?.children[0]?.children.at(-1)?.route.name,
    ).toBe('tickets-group-status');
  });

  it('is left out with the page denied', () => {
    const denied = new Set(['app:/tickets:tickets']);
    expect(buildRouteNavigation(routes, denied)[0]?.children ?? []).toEqual([]);
  });
});
