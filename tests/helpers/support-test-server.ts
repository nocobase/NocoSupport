import path from 'node:path';

import { defineStandaloneServer } from '@nocobase/app-server/node';
import {
  resolveAppRuntime,
  startApplicationInScope,
  type AppRuntimeDefinition,
  type AppScope,
} from '@nocobase/app-server/runtime';

import { createApp } from '../../server/app.js';
import SupportSampleDataProvider from '../../server/providers/support-sample-data.js';
import appRuntime from '../../server/runtime.js';

/**
 * The application's own standalone server without the demo story as sample data. A test that turns sample data on for
 * the example service catalog (`database/main/seeds/202610290002_support_services.ts`), so that tickets have a default
 * service, would otherwise also get the whole story (`server/providers/support-sample-data.ts`) before its own records.
 */
const runtime: AppRuntimeDefinition = {
  ...appRuntime,
  serviceProviders: appRuntime.serviceProviders.filter(
    (provider) => provider !== SupportSampleDataProvider,
  ),
};

const standalone = defineStandaloneServer({
  rootDir: path.resolve(import.meta.dirname, '../..'),
  appRuntime: runtime,
  createServer: async (scope: AppScope) =>
    startApplicationInScope(
      scope,
      createApp(await resolveAppRuntime(runtime, scope)),
    ),
});

export const createSupportTestServer = standalone.create;
