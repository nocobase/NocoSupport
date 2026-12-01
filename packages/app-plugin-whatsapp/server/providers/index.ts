import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { WhatsappProvider } from './whatsapp.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  WhatsappProvider,
];

export default serviceProviders;
