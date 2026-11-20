import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { describe, expect, it } from 'vitest';

import { agentModelsNavigation } from '../../client/lib/navigation-transform.js';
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

const settings = route({
  name: 'supportAgent',
  path: '/agent-settings',
  componentLoader: page,
  navigation: { title: 'navigation.agentSettings' },
});
const models = route({
  name: 'models',
  path: '/models',
  componentLoader: page,
  navigation: { title: 'navigation.models' },
});
const usage = route({
  name: 'usage',
  path: '/usage',
  componentLoader: page,
  navigation: { title: 'navigation.usage' },
});
const routes = [
  route({
    name: 'agentTeam',
    path: '/',
    navigation: { title: 'navigation.agentTeam' },
    children: [settings, models, usage],
  }),
];
const extend = (items: Parameters<typeof agentModelsNavigation>[0]) =>
  agentModelsNavigation(items);

describe('Models in the sidebar', () => {
  it('has no entry of its own: Agent settings stands for it and is lit there', () => {
    const team = agentModelsNavigation(
      buildRouteNavigation(routes, new Set()),
    )[0];
    expect(team?.children.map((item) => item.route.path)).toEqual([
      '/agent-settings',
      '/usage',
    ]);
    for (const pathname of ['/agent-settings', '/models'])
      expect(
        selectedNavigationId(routes, pathname, new Set(), '', extend),
      ).toBe(routeKey(settings));
    expect(selectedNavigationId(routes, '/usage', new Set(), '', extend)).toBe(
      routeKey(usage),
    );
  });

  it('keeps its entry for someone who may open it but not Agent settings, their only way in', () => {
    const denied = new Set([routeKey(settings)]);
    const team = agentModelsNavigation(buildRouteNavigation(routes, denied))[0];
    expect(team?.children.map((item) => item.route.path)).toEqual([
      '/models',
      '/usage',
    ]);
    expect(selectedNavigationId(routes, '/models', denied, '', extend)).toBe(
      routeKey(models),
    );
  });
});
