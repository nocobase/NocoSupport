import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { DiscordProvider } from './discord.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  DiscordProvider,
];

export default serviceProviders;
