import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { LinearProvider } from './linear.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  LinearProvider,
];

export default serviceProviders;
