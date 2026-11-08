import { groupFoundationNavigation } from '@nocobase/app-plugin-foundation/client';
import { Waypoints } from 'lucide-react';
import {
  TICKET_STATUS_ICONS,
  TICKET_STATUSES,
} from '../pages/support/tickets/ticket-statuses.js';
import type { TicketView } from '../pages/support/tickets/types.js';
import type { RouteNavigationItem } from '../routing/route-navigation.js';

/** Application-owned navigation customization, applied after permission filtering. */
export function transformNavigation(
  items: RouteNavigationItem[],
): RouteNavigationItem[] {
  return groupFoundationNavigation(
    ticketViewNavigation(
      intakeNavigation(
        overviewGroupNavigation(collapsePermissionNavigation(items)),
      ),
    ),
  );
}

/** All tickets' sub-menu: views as `/tickets/:view` knows them, then the SLA's and every ticket in one status, under headings. */
const TICKET_MENU_VIEWS: readonly TicketView[] = [
  'unassigned',
  'awaitingReply',
];
const TICKET_MENU_SLA_VIEWS: readonly TicketView[] = ['breached', 'warning'];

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
    const statusEntry = ({
      key,
      slug,
    }: (typeof TICKET_STATUSES)[number]): RouteNavigationItem => ({
      activePath: everything,
      activeSearch: { status: slug },
      route: {
        ...route,
        name: `tickets-status-${key}`,
        // The menu links to a route's path as it stands, its query with it.
        path: `${everything}?status=${slug}`,
        navigation: {
          title: `tickets.substatus.${key}`,
          icon: TICKET_STATUS_ICONS[key],
        },
      },
      children: [],
    });
    const section = (
      key: string,
      children: readonly RouteNavigationItem[],
      fold?: RouteNavigationItem['fold'],
    ): RouteNavigationItem => ({
      section: true,
      ...(fold ? { fold } : {}),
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
        // Every status is a long list the person may put away; it shows open until they do.
        section('status', TICKET_STATUSES.map(statusEntry), 'open'),
      ],
    };
  });
}

/**
 * All tickets' Tags group: every enabled tag, each every ticket carrying it. Folded until someone opens it, as there may
 * be many; none, and there is no group.
 */
export function ticketTagNavigation(
  items: readonly RouteNavigationItem[],
  tags: readonly {
    readonly id: string;
    readonly name: string;
    readonly icon?: NonNullable<
      RouteNavigationItem['route']['navigation']
    >['icon'];
  }[],
): RouteNavigationItem[] {
  return items.map((item) => {
    if (item.route.name !== 'tickets')
      return {
        ...item,
        children: ticketTagNavigation(item.children, tags),
      };
    if (tags.length === 0) return item;
    const { route } = item;
    const everything = route.path;
    return {
      ...item,
      children: [
        ...item.children,
        {
          section: true,
          fold: 'closed',
          route: {
            ...route,
            name: 'tickets-group-tags',
            path: `${route.path}#tags`,
            componentLoader: undefined,
            navigation: { title: 'navigation.ticketViews.tags' },
          },
          children: tags.map(({ id, name, icon }) => ({
            activePath: everything,
            activeSearch: { tagId: id },
            route: {
              ...route,
              name: `tickets-tag-${id}`,
              path: `${everything}?tagId=${encodeURIComponent(id)}`,
              navigation: { title: name, ...(icon ? { icon } : {}) },
            },
            children: [],
          })),
        },
      ],
    };
  });
}

/** Groups shown as one entry that opens their overview: Channels, and Integrations. */
const OVERVIEW_GROUPS: Readonly<Record<string, string>> = {
  supportChannels: 'supportChannelsOverview',
  supportIntegrations: 'supportIntegrationsOverview',
};

/**
 * Channels and Integrations each as one entry that opens its overview and stays lit on each of its pages. The overview
 * asks for no permission of its own, so it is what the other pages' permissions leave that decides: with none of them
 * the entry goes, and a group left with nothing goes with it.
 */
export function overviewGroupNavigation(
  items: readonly RouteNavigationItem[],
): RouteNavigationItem[] {
  return items.flatMap((item): RouteNavigationItem[] => {
    const overviewName = OVERVIEW_GROUPS[item.route.name];
    if (!overviewName) {
      const children = overviewGroupNavigation(item.children);
      return item.children.length > 0 &&
        children.length === 0 &&
        !item.route.componentLoader
        ? []
        : [{ ...item, children }];
    }
    const overview = item.children.find(
      (child) => child.route.name === overviewName,
    );
    if (!overview || item.children.length === 1) return [];
    return [
      {
        route: {
          ...overview.route,
          name: item.route.name,
          navigation: item.route.navigation,
        },
        children: [],
        activeRouteKeys: item.children.map(
          (child) =>
            `${child.route.packageName}:${child.route.path}:${child.route.id}`,
        ),
      },
    ];
  });
}

/** What came in through a channel and waits for a person, in the order the Channels group lists it. */
const INTAKE_ROUTES = ['pendingMail', 'formRequests'] as const;

/**
 * Pending mail and form requests under one Channels group: each is what a channel brought in that a person turns into a
 * ticket or sets aside. Their routes, paths and permissions stay as declared; the group follows All tickets, or without
 * it takes the place of the first of them the viewer may open, and goes when they may open neither.
 */
export function intakeNavigation(
  items: readonly RouteNavigationItem[],
): RouteNavigationItem[] {
  const intake = INTAKE_ROUTES.flatMap((name) =>
    items.filter((item) => item.route.name === name),
  );
  const rest = (item: RouteNavigationItem): RouteNavigationItem => ({
    ...item,
    children: intakeNavigation(item.children),
  });
  const first = intake[0];
  if (!first) return items.map(rest);
  const group: RouteNavigationItem = {
    route: {
      ...first.route,
      name: 'supportIntake',
      path: `${first.route.path}#channels`,
      componentLoader: undefined,
      navigation: { title: 'navigation.channels', icon: Waypoints },
    },
    children: intake,
  };
  const tickets = items.some((item) => item.route.name === 'tickets');
  return items.flatMap((item) => {
    if (intake.includes(item)) return item === first && !tickets ? [group] : [];
    return item.route.name === 'tickets' ? [rest(item), group] : [rest(item)];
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
