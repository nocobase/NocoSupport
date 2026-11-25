import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { UsersRound, Waypoints } from 'lucide-react';
import {
  TICKET_STATUS_ICONS,
  TICKET_STATUSES,
} from '../pages/support/tickets/ticket-statuses.js';
import type { TicketView } from '../pages/support/tickets/types.js';
import {
  routeKey,
  type RouteNavigationItem,
} from '../routing/route-navigation.js';

/**
 * The settings route group: one sidebar entry opening its home page. Its direct child groups are categories on that
 * page, the entries inside a category are modules (one card each), and the pages of a module group are its tabs.
 */
export const SETTINGS_GROUP = 'settings';
/** The settings home page, a navigation-less child of the settings group. */
export const SETTINGS_HOME = 'settingsHome';
/** The category a module registered directly under the settings group is shown in: the built-in `other` category's route. */
export const SETTINGS_FALLBACK_CATEGORY = 'systemSettings.other';

/**
 * The application's navigation as the sidebar shows it, from the routes the viewer may open. The shared router calls
 * this one function, so a template arranges its own menu here: Default only collapses the settings group.
 */
export function organizeNavigation(
  items: RouteNavigationItem[],
): RouteNavigationItem[] {
  // Application change: All tickets' views and the channels' intake are business navigation, outside System settings;
  // companies and contacts are one entry, Customers; the knowledge base and its external documents one entry,
  // Knowledge base, its gaps one of their own below it; Models is reached from Agent settings; Connections is one module over many pages, opening its
  // overview (`overviewGroupNavigation`).
  return agentModelsNavigation(
    knowledgeNavigation(
      customersNavigation(
        ticketViewNavigation(
          intakeNavigation(
            overviewGroupNavigation(collapseSettingsNavigation(items)),
          ),
        ),
      ),
    ),
  );
}

/** The settings home page of a settings group route, when the application registers one. */
export function settingsHomeRoute(
  route: AppClientRegisteredRoute,
): AppClientRegisteredRoute | undefined {
  if (route.name !== SETTINGS_GROUP || route.componentLoader) return undefined;
  return route.children?.find(
    (child) => child.name === SETTINGS_HOME && child.componentLoader,
  );
}

/** The personal settings group (`withSettingsShell`) and its home page, `/me`, which opens the first personal page. */
export const PERSONAL_SETTINGS_GROUP = 'personalSettings';
export const PERSONAL_SETTINGS_HOME = 'personalSettingsHome';

/**
 * The home page of the system or the personal settings group: where the group's breadcrumb level links, so the first
 * level of `System settings › page` and `Personal settings › page` leads back to `/settings` or `/me`.
 */
export function settingsAreaHomeRoute(
  route: AppClientRegisteredRoute,
): AppClientRegisteredRoute | undefined {
  const system = settingsHomeRoute(route);
  if (system) return system;
  if (route.name !== PERSONAL_SETTINGS_GROUP || route.componentLoader)
    return undefined;
  return route.children?.find(
    (child) => child.name === PERSONAL_SETTINGS_HOME && child.componentLoader,
  );
}

/**
 * The sidebar shows the settings group as one entry opening its home page; it stays selected on every page below the
 * group. Without a module the viewer may open, the entry disappears. An application without a home page keeps the
 * expanded group.
 */
export function collapseSettingsNavigation(
  items: RouteNavigationItem[],
): RouteNavigationItem[] {
  return items.flatMap((item) => {
    const home = settingsHomeRoute(item.route);
    if (!home) return [item];
    if (item.children.length === 0) return [];
    return [
      {
        route: { ...home, navigation: item.route.navigation },
        startGroup: true,
        children: [],
        activeRouteKeys: [home, ...descendantPages(item.route)].map(
          (route) => `${route.packageName}:${route.path}:${route.id}`,
        ),
      },
    ];
  });
}

function descendantPages(
  route: AppClientRegisteredRoute,
): AppClientRegisteredRoute[] {
  return (route.children ?? []).flatMap((child) => [
    ...(child.componentLoader ? [child] : []),
    ...descendantPages(child),
  ]);
}

export interface SettingsModule {
  /** The module's own route: a page, or the group whose pages are its tabs. */
  readonly route: AppClientRegisteredRoute;
  /** The page a card opens: the module page, or the first tab the viewer may open. */
  readonly target: AppClientRegisteredRoute;
}

export interface SettingsCategory {
  readonly route: AppClientRegisteredRoute;
  readonly modules: readonly SettingsModule[];
}

/**
 * The settings home's cards, from the permission-filtered navigation: one category per
 * child group of the settings group, in route order, and the modules the viewer may open in each. A module registered
 * directly under the settings group joins the fallback category. Empty categories are left out.
 */
export function settingsCatalog(
  items: readonly RouteNavigationItem[],
): SettingsCategory[] {
  const settings = items.find((item) => settingsHomeRoute(item.route));
  if (!settings) return [];
  const categories = settings.children.filter(
    (child) => !child.route.componentLoader,
  );
  const loose = settings.children
    .filter((child) => child.route.componentLoader)
    .flatMap(toModule);
  const result = categories.map((category) => ({
    route: category.route,
    modules: category.children.flatMap(toModule),
  }));
  if (loose.length) {
    const fallback = result.find(
      (category) => category.route.name === SETTINGS_FALLBACK_CATEGORY,
    );
    const declared = settings.route.children?.find(
      (child) => child.name === SETTINGS_FALLBACK_CATEGORY,
    );
    if (fallback)
      result[result.indexOf(fallback)] = {
        ...fallback,
        modules: [...fallback.modules, ...loose],
      };
    else
      result.push({
        route: declared ?? settings.route,
        modules: loose,
      });
  }
  return result.filter((category) => category.modules.length > 0);
}

function toModule(item: RouteNavigationItem): SettingsModule[] {
  if (item.route.componentLoader)
    return [{ route: item.route, target: item.route }];
  const target = firstPage(item);
  return target ? [{ route: item.route, target }] : [];
}

function firstPage(
  item: RouteNavigationItem,
): AppClientRegisteredRoute | undefined {
  for (const child of item.children) {
    if (child.route.componentLoader) return child.route;
    const nested = firstPage(child);
    if (nested) return nested;
  }
  return undefined;
}

/**
 * The navigation shown in place of the application's while a settings page is open: each category a headed section,
 * each module one entry. A module of several views opens its first view the viewer may open and stays selected on all
 * of them, the tabs inside the page switching between them; an entry also stays selected on the pages below its own
 * path, such as a record opened from it.
 */
export function settingsNavigation(
  catalog: readonly SettingsCategory[],
  routes: readonly AppClientRegisteredRoute[],
): RouteNavigationItem[] {
  const pages = allPages(routes);
  const key = (route: AppClientRegisteredRoute): string =>
    `${route.packageName}:${route.path}:${route.id}`;
  return catalog.map((category) => ({
    route: category.route,
    children: category.modules.map((module) => {
      const own = [module.target, ...descendantPages(module.route)];
      const below = pages.filter((page) =>
        own.some((route) => page.path.startsWith(`${route.path}/`)),
      );
      return {
        route: module.route.componentLoader
          ? module.route
          : { ...module.target, navigation: module.route.navigation },
        children: [],
        activeRouteKeys: [...new Set([...own, ...below].map(key))],
      };
    }),
  }));
}

function allPages(
  routes: readonly AppClientRegisteredRoute[],
): AppClientRegisteredRoute[] {
  return routes.flatMap((route) => [
    ...(route.componentLoader ? [route] : []),
    ...allPages(route.children ?? []),
  ]);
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
        // Every status is a long list under the views used most: folded until someone opens it, as the tags are,
        // and open by itself while one of its views is shown.
        section('status', TICKET_STATUSES.map(statusEntry), 'closed'),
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

/** Groups shown as one entry that opens their overview: Connections. */
const OVERVIEW_GROUPS: Readonly<Record<string, string>> = {
  supportConnections: 'supportConnectionsOverview',
};

/**
 * The overview page a group with no page of its own opens (Connections): where its breadcrumb level leads,
 * as the menu's entry does. Nothing for any other route.
 */
export function overviewRoute(
  route: AppClientRegisteredRoute,
): AppClientRegisteredRoute | undefined {
  const overviewName = OVERVIEW_GROUPS[route.name];
  if (!overviewName || route.componentLoader) return undefined;
  return route.children?.find(
    (child) => child.name === overviewName && child.componentLoader,
  );
}

/**
 * Connections as one entry that opens its overview and stays lit on each of its pages. The overview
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
// Mail and the web form first, both answered by mail; then each group channel.
const INTAKE_ROUTES = [
  'pendingMail',
  'formRequests',
  'feishuGroups',
  'slackGroups',
  'discordGroups',
  'teamsGroups',
] as const;

/**
 * Companies and contacts as one sidebar entry, Customers, whose pages switch between the two lists by tabs
 * (`CustomersHeader`): the companies entry, renamed, standing for the contacts pages too; the contacts entry alone when
 * the companies are not open to the person.
 */
export function customersNavigation(
  items: readonly RouteNavigationItem[],
): RouteNavigationItem[] {
  const companies = items.find((item) => item.route.name === 'companies');
  const contacts = items.find((item) => item.route.name === 'contacts');
  const kept = companies ?? contacts;
  if (!kept)
    return items.map((item) => ({
      ...item,
      children: customersNavigation(item.children),
    }));
  const other = kept === companies ? contacts : undefined;
  const merged: RouteNavigationItem = {
    ...kept,
    activeRouteKeys: [
      ...(kept.activeRouteKeys ?? []),
      ...(other ? [routeKey(other.route)] : []),
    ],
    route: {
      ...kept.route,
      navigation: {
        ...kept.route.navigation,
        title: 'navigation.customers',
        icon: UsersRound,
      },
    },
  };
  return items.flatMap((item) =>
    item === kept ? [merged] : item === other ? [] : [item],
  );
}

/**
 * Pending mail, each group channel's groups and form requests under one Channels group: each is what a channel brought in that a
 * person turns into a ticket, sets aside or says whose it is. Their routes, paths and permissions stay as declared; the
 * group follows All tickets, or without it takes the place of the first of them the viewer may open, and goes when they
 * may open none.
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

/**
 * Models is reached from Agent settings, beside the model chosen there, so it has no sidebar entry of its own: Agent
 * settings' entry stands for it and is lit there. Whoever may open Models but not Agent settings keeps the entry, as
 * they have no other way in.
 */
export function agentModelsNavigation(
  items: readonly RouteNavigationItem[],
): RouteNavigationItem[] {
  const settings = items.find((item) => item.route.name === 'supportAgent');
  const models = items.find((item) => item.route.name === 'models');
  if (!settings || !models)
    return items.map((item) => ({
      ...item,
      children: agentModelsNavigation(item.children),
    }));
  return items.flatMap((item) =>
    item === models
      ? []
      : item === settings
        ? [
            {
              ...settings,
              activeRouteKeys: [
                ...(settings.activeRouteKeys ?? []),
                routeKey(models.route),
              ],
            },
          ]
        : [item],
  );
}

/**
 * The knowledge base and its external documents as one sidebar entry, Knowledge base, whose pages switch by tabs
 * (`KnowledgeHeader`): the knowledge base's entry, lit on the external documents and their drawers. They share one page
 * grant, so those are never shown without it. The gaps keep an entry of their own, below it, with their count.
 */
export function knowledgeNavigation(
  items: readonly RouteNavigationItem[],
): RouteNavigationItem[] {
  const knowledge = items.find((item) => item.route.name === 'knowledge');
  if (!knowledge)
    return items.map((item) => ({
      ...item,
      children: knowledgeNavigation(item.children),
    }));
  const others = items.filter((item) =>
    ['knowledgeSources'].includes(item.route.name),
  );
  const merged: RouteNavigationItem = {
    ...knowledge,
    activeRouteKeys: [
      ...(knowledge.activeRouteKeys ?? []),
      ...others.map((item) => routeKey(item.route)),
    ],
  };
  return items.flatMap((item) =>
    item === knowledge ? [merged] : others.includes(item) ? [] : [item],
  );
}
