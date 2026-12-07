import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import locales from './locales/index.js';
import serviceProviders from './providers/index.js';

const messaging: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-messaging',
  locales,
  serviceProviders,
});

export default messaging;
