import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import locales from './locales/index.js';
import serviceProviders from './providers/index.js';

const whatsapp: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-whatsapp',
  locales,
  serviceProviders,
});

export default whatsapp;
