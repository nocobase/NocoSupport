import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { WechatProvider } from './wechat.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  WechatProvider,
];

export default serviceProviders;
