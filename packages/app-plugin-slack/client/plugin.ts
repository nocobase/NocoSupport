import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import locales from './locales/index.js';
import serviceProviders from './providers/index.js';

const slack: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-slack',
  locales,
  serviceProviders,
});

export default slack;
