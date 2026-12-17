import {
  defineAppConfig,
  envBoolean,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

import type { ConnectionsConfig } from './outbound.js';

export type { ConnectionsConfig } from './outbound.js';

/** The factory an application registers as its `connections` configuration section. */
export function defineConnectionsConfig(): AppConfigFactory<ConnectionsConfig> {
  return defineAppConfig<ConnectionsConfig>({
    env: {
      CONNECTIONS_ALLOW_PRIVATE_TARGETS: envBoolean('allowPrivateTargets', {
        description:
          'Lets connections (such as a Jira site or a Studio server) reach plain HTTP and private addresses; for development, tests, or a platform on this deployment\'s own network.',
        required: false,
      }),
    },
    defaults: () => ({ allowPrivateTargets: false }),
  });
}
