import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { SlackProvider } from './slack.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  SlackProvider,
];

export default serviceProviders;
