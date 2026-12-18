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
    'approvals',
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
  ])
    entities[table] = [{ id: table }];
  const { params, missing } = routeParams(entities, 'admin', 'skill');
  const names = new Set<string>();
  function visit(route: AppClientRegisteredRoute) {
    for (const [, name] of route.path.matchAll(/:(\w+)/g)) names.add(name);
    route.children?.forEach(visit);
  }
  app.routes.forEach(visit);
  expect(
    [...names].filter(
      (name) => !Object.hasOwn(params, name) && !Object.hasOwn(missing, name),
    ),
  ).toEqual([]);
});
