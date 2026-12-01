import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { StudioProvider } from './studio.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  StudioProvider,
];

export default serviceProviders;
