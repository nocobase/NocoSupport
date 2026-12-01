import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { GithubProvider } from './github.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  GithubProvider,
];

export default serviceProviders;
