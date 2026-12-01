import {
  defineSystemSettingsRoutes,
  type AppClientRouteContribution,
} from '@nocobase/app-client/plugins';
import { Cable } from 'lucide-react';

import { CONNECTIONS_SETTINGS } from './constants.js';
import type { ConnectionsClientOptions } from './options.js';

/**
 * System settings › Integrations › Connections at `/settings/platform-connections`. Integrations is a category of this
 * plugin's own, which platform plugins join with `parent: 'integrations'`; an application renames, reorders or hides it
 * with `defineSettingsCategories()`, or leaves both out with `routes: false` and routes `ConnectionsPage` itself. The page checks the `connections` settings item's `read`, as its endpoints do.
 */
export default function routes(
  options: ConnectionsClientOptions | undefined,
): readonly AppClientRouteContribution[] {
  if (options?.routes === false) return [];
  return [
    defineSystemSettingsRoutes([
      {
        name: 'integrations',
        category: true,
        navigation: { title: 'navigation.integrations', order: 350 },
        children: [],
      },
      {
        parent: 'integrations',
        name: 'connectionsSettings',
        path: '/platform-connections',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: CONNECTIONS_SETTINGS },
          action: 'read',
        },
        navigation: {
          title: 'navigation.connections',
          description: 'navigation.connectionsDescription',
          icon: Cable,
        },
        breadcrumb: { title: 'navigation.connections' },
        componentLoader: () => import('./pages/connections.js'),
      },
    ]),
  ];
}
