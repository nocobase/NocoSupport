import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import serviceProviders from './providers/index.js';
import locales from './locales/index.js';

const jira: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-jira',
  locales,
  serviceProviders,
});

export default jira;
