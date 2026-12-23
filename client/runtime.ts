import defaultConfigs from './config/index.js';
import { createAppClientConfig } from '@nocobase/app-client';
import { defineAppRuntime } from '@nocobase/app-client/runtime';

import { headerActionOverrides, headerActions } from './header-actions.js';
import locales from './locales/index.js';
import routeComponentOverrides from './overrides/index.js';
import plugins from './plugins.js';
import reactProviders from './react-providers.js';
import { createApplicationRoutes } from './routes.js';
import serviceProviders from './service-provider.js';
import { userMenuItemOverrides, userMenuItems } from './user-menu.js';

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
  userMenuItems,
  userMenuItemOverrides,
  // Plugin pages this application took over with `nocobase plugin eject` (the generated module; the Users plugin's list,
  // which lists customer portal accounts on a tab of their own), then the ones it replaced by hand before ejecting
  // existed.
  routeComponentOverrides: [
    ...routeComponentOverrides,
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
  // The approvals plugin's center (/approvals and what is under it) is not used: Support's own approval pages stand at
  // that address (client/routes.ts), over the same documents. Its System settings › Approvals pages stay.
  excludedRouteIds: [
    '@nocobase/app-plugin-approvals:approvals',
    '@nocobase/app-plugin-agents:agents',
    '@nocobase/app-plugin-agents:runtimes',
    // The Mail plugin's System settings › Mail: only the support mailboxes have mail accounts here, so what it showed
    // of them, their sync runs and sends, is on each mailbox's own page (2026-11-30); its address goes there.
    '@nocobase/app-plugin-mail:mailSettings',
  ],
});

export default appRuntime;
