import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import locales from './locales/index.js';
import serviceProviders from './providers/index.js';

const feishu: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-feishu',
  locales,
  serviceProviders,
});

export default feishu;
