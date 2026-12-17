import { defineConnectionsConfig } from '@nocobase/app-plugin-connections/server/config';

// The connections plugin's section: `allowPrivateTargets` (env `CONNECTIONS_ALLOW_PRIVATE_TARGETS`), off unless a
// deployment's Jira or Studio is on its own network, or for development and tests.
export default defineConnectionsConfig();
