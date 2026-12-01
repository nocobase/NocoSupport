import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { TeamsProvider } from './teams.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  TeamsProvider,
];

export default serviceProviders;
