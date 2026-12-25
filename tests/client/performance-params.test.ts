import {
  resolveAppClientContributions,
  type AppClientRegisteredRoute,
} from '@nocobase/app-client/plugins';
import { it, expect } from 'vitest';
import plugins from '../../client/plugins.js';
import routes from '../../client/routes.js';
import runtime from '../../client/runtime.js';
import {
  routeParams,
  type Entities,
} from '../../server/test-data/perf/params.js';
import { registeredPluginRoutes } from '../helpers/plugin-routes.js';

it('covers every dynamic application and plugin page with a parameter or a reason', () => {
  const app = resolveAppClientContributions(
    [
      { packageName: runtime.packageName, source: 'application', routes },
      ...plugins.plugins.map((p) => registeredPluginRoutes(p.packageName)),
    ],
    { excludedRouteIds: runtime.excludedRouteIds },
  );
  // Actual records and API responses are checked in performance-test-data.test.ts.
  const entities: Entities = {};
  for (const table of [
    'tickets',
    'contacts',
    'companies',
    'companyServices',
    'tasks',
    'kbDocs',
    'supportKnowledgeGaps',
    'supportAgentRuns',
    'supportKnowledgeSources',
    'supportApiClients',
    'assignmentRules',
    'supportFormRequests',
    'supportMailboxes',
    'supportMailServers',
    'messagingChats',
    'connections',
    'apikey',
    'apiKeySystemKeys',
    'approvalFlowDocuments',
    'authorizationDefaultAccessRules',
  ])
    entities[table] = [{ id: table }];
  entities.messagingChats[0].platform = 'discord';
  entities.authorizationDefaultAccessRules[0].key = 'rule';
  const { params, missing, routeBindings } = routeParams(
    entities,
    'admin',
    'skill',
    { version: '1', portalTicketId: 'portal-ticket' },
  );
  const names = new Set<string>();
  const routeNames = new Map<string, string>();
  function visit(route: AppClientRegisteredRoute) {
    routeNames.set(route.id, route.path);
    for (const [, name] of route.path.matchAll(/:(\w+)/g)) names.add(name);
    route.children?.forEach(visit);
  }
  app.routes.forEach(visit);
  expect(
    [...names].filter(
      (name) => !Object.hasOwn(params, name) && !Object.hasOwn(missing, name),
    ),
  ).toEqual([]);
  // A binding to a route that is gone, or to a parameter it does not take, would go unnoticed by the collector.
  for (const [id, bound] of Object.entries(routeBindings)) {
    const path = routeNames.get(id);
    expect(path, `${id} is a route`).toBeDefined();
    const taken = [...path!.matchAll(/:(\w+)/g)].map(([, name]) => name);
    expect(
      Object.keys(bound).filter((name) => !taken.includes(name)),
      `${id} takes them`,
    ).toEqual([]);
  }
  expect(
    Object.keys(missing).filter((name) => Object.hasOwn(params, name)),
  ).toEqual([]);
});
