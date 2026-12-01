import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { MessagingProvider } from './messaging.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  MessagingProvider,
];

export default serviceProviders;
