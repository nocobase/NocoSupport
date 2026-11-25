import defaultConfigs from './config/index.js';
import { createAppClientConfig } from '@nocobase/app-client';
import { defineAppRuntime } from '@nocobase/app-client/runtime';
import {
  USER_CREATE_ROUTE_ID,
  USER_EDIT_ROUTE_ID,
  USERS_ROUTE_ID,
} from '@nocobase/app-plugin-users/client';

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
  // User management comes from the Users plugin; the application keeps its own list (a person's sign-in and password
  // reset, portal accounts told apart) and its own form (a role scope with no role to offer is not shown), changed from
  // the template's copies it had before the plugin took them over.
  routeComponentOverrides: [
    {
      routeId: USERS_ROUTE_ID,
      componentLoader: () => import('./pages/settings/users.js'),
    },
    {
      routeId: USER_CREATE_ROUTE_ID,
      presentation: {
        kind: 'dialog',
        title: 'management.newUser',
        namespace: '@nocobase/app-plugin-users',
      },
      componentLoader: () => import('./pages/settings/user-form.js'),
    },
    {
      routeId: USER_EDIT_ROUTE_ID,
      presentation: {
        kind: 'drawer',
        title: 'management.editUser',
        namespace: '@nocobase/app-plugin-users',
      },
      componentLoader: () => import('./pages/settings/user-form.js'),
    },
  ],
  // The Agents plugin's System settings › AI pages: the application routes Skills, Models and Usage under Agent
  // management (`client/routes.ts`), at the user's request, and runs no runners, so Agents and Runtimes are not used.
  excludedRouteIds: [
    '@nocobase/app-plugin-agents:agents',
    '@nocobase/app-plugin-agents:runtimes',
    '@nocobase/app-plugin-agents:skills',
    '@nocobase/app-plugin-agents:models',
    '@nocobase/app-plugin-agents:usage',
    // The in-app plugin's inbox page: the application has its own at `/inbox` (`client/pages/inbox/`), which lists the
    // support notices beside the plugin's.
    '@nocobase/app-plugin-notification-in-app:inbox',
  ],
});

export default appRuntime;
