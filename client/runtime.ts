import defaultConfigs from './config/index.js';
import { createAppClientConfig } from '@nocobase/app-client';
import { defineAppRuntime } from '@nocobase/app-client/runtime';

import { headerActionOverrides, headerActions } from './header-actions.js';
import locales from './locales/index.js';
import plugins from './plugins.js';
import reactProviders from './react-providers.js';
import { createApplicationRoutes } from './routes.js';
import serviceProviders from './service-provider.js';

const appRuntime = defineAppRuntime({
  packageName: 'nocosupport',
  createAppConfig: createAppClientConfig,
  defaultConfigs,
  serviceProviders,
  locales,
  reactProviders,
  routes: () => createApplicationRoutes(),
  plugins,
  headerActions,
  headerActionOverrides,
  // The Agents plugin's System settings › AI pages: the application routes Skills, Models and Usage under Agent
  // management (`client/routes.ts`), at the user's request, and runs no runners, so Agents and Runtimes are not used.
  excludedRouteIds: [
    '@nocobase/app-plugin-agents:agents',
    '@nocobase/app-plugin-agents:runtimes',
    '@nocobase/app-plugin-agents:skills',
    '@nocobase/app-plugin-agents:models',
    '@nocobase/app-plugin-agents:usage',
  ],
});

export default appRuntime;
