import { groupFoundationNavigation } from '@nocobase/app-plugin-foundation/client';
import type {
  TicketState,
  TicketView,
} from '../pages/support/tickets/types.js';
import type { RouteNavigationItem } from '../routing/route-navigation.js';

/** Application-owned navigation customization, applied after permission filtering. */
export function transformNavigation(
  items: RouteNavigationItem[],
): RouteNavigationItem[] {
  return groupFoundationNavigation(
    ticketViewNavigation(collapsePermissionNavigation(items)),
  );
}

/** All tickets' sub-menu: views as `/tickets/:view` knows them, then more of them and every ticket in one status, under headings. */
const TICKET_MENU_VIEWS: readonly TicketView[] = ['unassigned', 'all'];
const TICKET_MENU_SLA_VIEWS: readonly TicketView[] = ['warning', 'breached'];
const TICKET_MENU_STATES: readonly TicketState[] = [
  'pending',
  'paused',
  'done',
];

/**
 * All tickets as a collapsible menu of its views. They are one route with a parameter, so that moving between them keeps
 * the open ticket mounted; each entry here is that route at one value, and All tickets itself opens every ticket, which
 * is why no entry under it says All.
 */
export function ticketViewNavigation(
  items: readonly RouteNavigationItem[],
): RouteNavigationItem[] {
  return items.map((item) => {
    if (item.route.name !== 'tickets')
      return { ...item, children: ticketViewNavigation(item.children) };
    const { route } = item;
    const everything = `${route.path}/everything`;
    const viewEntry = (view: TicketView): RouteNavigationItem => {
      const path = `${route.path}/${view}`;
      return {
        activePath: path,
        route: {
          ...route,
          name: `tickets-${view}`,
          path,
          navigation: { title: `tickets.views.${view}` },
        },
        children: [],
      };
    };
    const stateEntry = (state: TicketState): RouteNavigationItem => ({
      activePath: everything,
      activeSearch: { status: state },
      route: {
        ...route,
        name: `tickets-status-${state}`,
        // The menu links to a route's path as it stands, its query with it.
        path: `${everything}?status=${state}`,
        navigation: { title: `tickets.status.${state}` },
      },
      children: [],
    });
    const section = (
      key: string,
      children: readonly RouteNavigationItem[],
    ): RouteNavigationItem => ({
      section: true,
      route: {
        ...route,
        name: `tickets-group-${key}`,
        path: `${route.path}#${key}`,
        componentLoader: undefined,
        navigation: { title: `navigation.ticketViews.${key}` },
      },
      children,
    });
    return {
      ...item,
      activePath: everything,
      route: { ...route, path: everything },
      children: [
        ...TICKET_MENU_VIEWS.map(viewEntry),
        section('sla', TICKET_MENU_SLA_VIEWS.map(viewEntry)),
        section('status', TICKET_MENU_STATES.map(stateEntry)),
      ],
    };
  });
}

/**
 * All tickets' Status group as the sub-statuses there are, each every ticket in it, in place of the statuses it shows
 * until they have been read.
 */
export function ticketSubstatusNavigation(
  items: readonly RouteNavigationItem[],
  substatuses: readonly {
    readonly id: string;
    readonly status: TicketState;
    readonly label: string;
    readonly icon?: NonNullable<
      RouteNavigationItem['route']['navigation']
    >['icon'];
  }[],
): RouteNavigationItem[] {
  return items.map((item) => {
    if (item.route.name !== 'tickets-group-status')
      return {
        ...item,
        children: ticketSubstatusNavigation(item.children, substatuses),
      };
    if (substatuses.length === 0)
      return { ...item, children: [...item.children] };
    const everything = item.route.path.replace(/#.*$/u, '/everything');
    return {
      ...item,
      children: substatuses.map(({ id, status, label, icon }) => ({
        activePath: everything,
        activeSearch: { substatusId: id },
        route: {
          ...item.route,
          name: `tickets-substatus-${id}`,
          componentLoader: item.children[0]?.route.componentLoader,
          path: `${everything}?status=${status}&substatusId=${encodeURIComponent(id)}`,
          navigation: { title: label, ...(icon ? { icon } : {}) },
        },
        children: [],
      })),
    };
  });
}

/** One sidebar entry opens the first readable tab; original routes and guards remain unchanged. */
export function collapsePermissionNavigation(
  items: RouteNavigationItem[],
): RouteNavigationItem[] {
  return items.map((item) => {
    if (item.route.name !== 'permissionManagement')
      return {
        ...item,
        children: collapsePermissionNavigation([...item.children]),
      };
    const first = item.children[0];
    if (!first) return item;
    return {
      route: {
        ...first.route,
        name: item.route.name,
        navigation: item.route.navigation,
      },
      children: [],
      activeRouteKeys: item.children.map(
        (child) =>
          `${child.route.packageName}:${child.route.path}:${child.route.id}`,
      ),
    };
  });
}
