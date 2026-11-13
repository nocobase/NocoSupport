import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { describe, expect, it } from 'vitest';

import { customersNavigation } from '../../client/lib/navigation-transform.js';
import {
  buildRouteNavigation,
  routeKey,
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

const companies = route({
  name: 'companies',
  path: '/companies',
  componentLoader: page,
  navigation: { title: 'navigation.companies' },
});
const contacts = route({
  name: 'contacts',
  path: '/contacts',
  componentLoader: page,
  navigation: { title: 'navigation.contacts' },
  children: [
    route({
      name: 'contact-detail',
      path: '/contacts/:contactId',
      componentLoader: page,
    }),
  ],
});
const routes = [
  route({
    name: 'support',
    path: '/',
    navigation: { title: 'navigation.support' },
    children: [companies, contacts],
  }),
];
const extend = (items: Parameters<typeof customersNavigation>[0]) =>
  customersNavigation(items);

describe('companies and contacts in the sidebar', () => {
  it('are one entry, Customers, opening the companies and lit on the contacts too', () => {
    const support = customersNavigation(
      buildRouteNavigation(routes, new Set()),
    )[0];
    expect(
      support?.children.map((item) => [
        item.route.path,
        item.route.navigation?.title,
      ]),
    ).toEqual([['/companies', 'navigation.customers']]);
    for (const pathname of ['/companies', '/contacts', '/contacts/c-1'])
      expect(
        selectedNavigationId(routes, pathname, new Set(), '', extend),
      ).toBe(routeKey(companies));
  });

  it('is the contacts alone for someone who may not open the companies', () => {
    const support = customersNavigation(
      buildRouteNavigation(routes, new Set([routeKey(companies)])),
    )[0];
    expect(
      support?.children.map((item) => [
        item.route.path,
        item.route.navigation?.title,
      ]),
    ).toEqual([['/contacts', 'navigation.customers']]);
  });
});
