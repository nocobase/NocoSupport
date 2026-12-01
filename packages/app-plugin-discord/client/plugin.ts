import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import locales from './locales/index.js';
import serviceProviders from './providers/index.js';

const discord: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-discord',
  locales,
  serviceProviders,
});

export default discord;
