import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import locales from './locales/index.js';
import serviceProviders from './providers/index.js';

const wechat: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-wechat',
  locales,
  serviceProviders,
});

export default wechat;
