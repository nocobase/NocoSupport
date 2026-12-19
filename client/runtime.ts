import defaultConfigs from './config/index.js';
import { createAppClientConfig } from '@nocobase/app-client';
import { defineAppRuntime } from '@nocobase/app-client/runtime';
import {
  USER_CREATE_ROUTE_ID,
  USER_EDIT_ROUTE_ID,
  USERS_ROUTE_ID,
} from '@nocobase/app-plugin-users/client/routes';

import { headerActionOverrides, headerActions } from './header-actions.js';
import locales from './locales/index.js';
import routeComponentOverrides from './overrides/index.js';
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
  // Plugin pages this application took over with `nocobase plugin eject` (the generated module), then the ones it
  // replaced by hand before ejecting existed.
  // User management comes from the Users plugin; the application keeps its own list (a person's sign-in and password
  // reset, portal accounts told apart) and its own form (a role scope with no role to offer is not shown), changed from
  // the template's copies it had before the plugin took them over.
  routeComponentOverrides: [
    ...routeComponentOverrides,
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
    {
      // The Agents plugin's Models page, with a service that is on drawn in this application's green.
      routeId: '@nocobase/app-plugin-agents:models',
      componentLoader: () => import('./pages/support/agent/models.js'),
    },
    {
      // The Agents plugin's skill page, with the application's back button before its title.
      routeId: '@nocobase/app-plugin-agents:skillsDetail',
      componentLoader: () => import('./pages/support/agent/skill-page.js'),
    },
  ],
  // The Agents plugin's System settings › AI pages: Models, Skills and Usage are used there, beside the application's
  // Evaluations; the application runs no runners, so Agents and Runtimes are not.
  excludedRouteIds: [
    '@nocobase/app-plugin-agents:agents',
    '@nocobase/app-plugin-agents:runtimes',
    // The in-app plugin's inbox page: the application has its own at `/inbox` (`client/pages/inbox/`), which lists the
    // support notices beside the plugin's.
    '@nocobase/app-plugin-notification-in-app:inbox',
    // The Mail plugin's System settings › Mail: only the support mailboxes have mail accounts here, so what it showed
    // of them, their sync runs and sends, is on each mailbox's own page (2026-11-30); its address goes there.
    '@nocobase/app-plugin-mail:mailSettings',
  ],
});

export default appRuntime;
