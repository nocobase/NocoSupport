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
// Registered routes always carry a path; a pathless group has its parent's, which route matching reads.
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
    path: '/',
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
          '/tickets/everything?status=open',
          '/tickets/everything?status=waiting',
          '/tickets/everything?status=postponed',
          '/tickets/everything?status=resolved',
          '/tickets/everything?status=closed',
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
    const scheduled = '/tickets/everything?status=postponed';
    expect(selected('/tickets/everything', '?status=postponed&page=2')).toBe(
      routeKey(entry(scheduled)!.route),
    );
    expect(selected('/tickets/everything/t-1', '?status=postponed')).toBe(
      routeKey(entry(scheduled)!.route),
    );
    expect(selected('/tickets/everything', '')).toBe(
      routeKey(ticketsItem()!.route),
    );
    // A status on another view is that view's filter.
    expect(selected('/tickets/unassigned', '?status=postponed')).toBe(
      routeKey(entry('/tickets/unassigned')!.route),
    );
  });

  it('marks every status with its icon', () => {
    const status = ticketsItem()?.children.find(
      (child) => child.route.name === 'tickets-group-status',
    );
    expect(status?.children).toHaveLength(5);
    // The statuses fold at their heading, open at first; only SLA risk stays always shown.
    expect(status?.fold).toBe('open');
    expect(
      ticketsItem()?.children.find(
        (child) => child.route.name === 'tickets-group-sla',
      )?.fold,
    ).toBeUndefined();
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
    expect(group).toMatchObject({ section: true, fold: 'closed' });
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

describe('channels in the sidebar', () => {
  const channelRoutes = [
    route({
      name: 'settings',
      path: '/settings',
      navigation: { title: 'settings' },
      children: [
        route({
          name: 'supportChannels',
          path: '/settings',
          navigation: { title: 'navigation.channels' },
          children: [
            route({
              name: 'supportChannelsOverview',
              path: '/settings/channels',
              componentLoader: page,
              navigation: { title: 'navigation.channels' },
            }),
            route({
              name: 'supportApiClients',
              path: '/settings/api-access',
              componentLoader: page,
              authz: {
                resource: { type: 'settings', id: 'a' },
                action: 'read',
              },
              navigation: { title: 'navigation.apiClients' },
            }),
            route({
              name: 'supportMailboxes',
              path: '/settings/support-mailboxes',
              componentLoader: page,
              authz: {
                resource: { type: 'settings', id: 'm' },
                action: 'read',
              },
              navigation: { title: 'mail.mailboxes' },
            }),
          ],
        }),
      ],
    }),
  ];
  const api = 'app:/settings/api-access:supportApiClients';
  const mail = 'app:/settings/support-mailboxes:supportMailboxes';

  it('is one entry opening the overview, lit on each channel page', () => {
    const entry = buildRouteNavigation(channelRoutes, new Set())[0]
      ?.children[0];
    expect(entry?.route.path).toBe('/settings/channels');
    expect(entry?.route.navigation?.title).toBe('navigation.channels');
    expect(entry?.children).toEqual([]);
    expect(
      selectedNavigationId(
        channelRoutes,
        '/settings/support-mailboxes',
        new Set(),
      ),
    ).toBe(routeKey(entry!.route));
  });

  it('stays for someone who may read one channel', () => {
    expect(
      buildRouteNavigation(channelRoutes, new Set([mail]))[0]?.children[0]
        ?.route.path,
    ).toBe('/settings/channels');
  });

  it('goes for someone who may read none, with a group it leaves empty', () => {
    expect(buildRouteNavigation(channelRoutes, new Set([api, mail]))).toEqual(
      [],
    );
  });
});

describe('integrations in the sidebar', () => {
  const integrationRoutes = [
    route({
      name: 'settings',
      path: '/settings',
      navigation: { title: 'settings' },
      children: [
        route({
          name: 'supportIntegrations',
          path: '/settings',
          navigation: { title: 'navigation.integrations' },
          children: [
            route({
              name: 'supportIntegrationsOverview',
              path: '/settings/integrations',
              componentLoader: page,
              navigation: { title: 'navigation.integrations' },
            }),
            route({
              name: 'supportGithub',
              path: '/settings/integrations/github',
              componentLoader: page,
              authz: {
                resource: { type: 'settings', id: 'g' },
                action: 'read',
              },
              navigation: { title: 'navigation.github' },
            }),
          ],
        }),
      ],
    }),
  ];
  const github = 'app:/settings/integrations/github:supportGithub';

  it('is one entry opening the overview, lit on GitHub’s page', () => {
    const entry = buildRouteNavigation(integrationRoutes, new Set())[0]
      ?.children[0];
    expect(entry?.route.path).toBe('/settings/integrations');
    expect(entry?.route.navigation?.title).toBe('navigation.integrations');
    expect(entry?.children).toEqual([]);
    expect(
      selectedNavigationId(
        integrationRoutes,
        '/settings/integrations/github',
        new Set(),
      ),
    ).toBe(routeKey(entry!.route));
  });

  it('goes for someone who may read no integration', () => {
    expect(buildRouteNavigation(integrationRoutes, new Set([github]))).toEqual(
      [],
    );
  });
});

describe('what came in through a channel, in the sidebar', () => {
  const intakeRoutes = [
    route({
      name: 'support',
      path: '/',
      navigation: { title: 'navigation.support' },
      children: [
        route({
          name: 'tickets',
          path: '/tickets',
          componentLoader: page,
          navigation: { title: 'navigation.tickets' },
        }),
        route({
          name: 'contacts',
          path: '/contacts',
          componentLoader: page,
          navigation: { title: 'navigation.contacts' },
        }),
        route({
          name: 'formRequests',
          path: '/form-requests',
          componentLoader: page,
          authz: { resource: { type: 'settings', id: 'f' }, action: 'read' },
          navigation: { title: 'formRequests.title' },
        }),
        route({
          name: 'pendingMail',
          path: '/pending-mail',
          componentLoader: page,
          authz: { resource: { type: 'settings', id: 'p' }, action: 'read' },
          navigation: { title: 'mail.pending' },
        }),
      ],
    }),
  ];
  const forms = 'app:/form-requests:formRequests';
  const mail = 'app:/pending-mail:pendingMail';
  const support = (denied: ReadonlySet<string>) =>
    buildRouteNavigation(intakeRoutes, denied)[0]?.children ?? [];

  it('groups mail and forms under Channels, keeping their own pages', () => {
    const items = support(new Set());
    // Right under All tickets, wherever the two are declared.
    expect(items.map((item) => item.route.name)).toEqual([
      'tickets',
      'supportIntake',
      'contacts',
    ]);
    const channels = items[1];
    expect(channels?.route.navigation?.title).toBe('navigation.channels');
    expect(channels?.route.componentLoader).toBeUndefined();
    expect(channels?.children.map((child) => child.route.path)).toEqual([
      '/pending-mail',
      '/form-requests',
    ]);
    expect(
      selectedNavigationId(intakeRoutes, '/pending-mail/mail-1', new Set()),
    ).toBe(mail);
  });

  it('keeps the group with one of them, and drops it with neither', () => {
    expect(
      support(new Set([forms]))[1]?.children.map((child) => child.route.name),
    ).toEqual(['pendingMail']);
    expect(
      support(new Set([forms, mail])).map((item) => item.route.name),
    ).toEqual(['tickets', 'contacts']);
  });
});
