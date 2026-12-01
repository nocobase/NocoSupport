import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { FeishuProvider } from './feishu.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  FeishuProvider,
];

export default serviceProviders;
