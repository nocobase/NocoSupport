import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import serviceProviders from './providers/index.js';
import locales from './locales/index.js';

const linear: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-linear',
  locales,
  serviceProviders,
});

export default linear;
