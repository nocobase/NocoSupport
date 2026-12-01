import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import locales from './locales/index.js';
import serviceProviders from './providers/index.js';

const teams: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-teams',
  locales,
  serviceProviders,
});

export default teams;
