import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import serviceProviders from './providers/index.js';
import locales from './locales/index.js';

const nocobaseStudio: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-nocobase-studio',
  locales,
  serviceProviders,
});

export default nocobaseStudio;
