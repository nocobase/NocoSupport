import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { JiraProvider } from './jira.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  JiraProvider,
];

export default serviceProviders;
