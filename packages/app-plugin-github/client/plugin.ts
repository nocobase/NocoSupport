import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import serviceProviders from './providers/index.js';
import locales from './locales/index.js';

const github: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-github',
  locales,
  serviceProviders,
});

export default github;
