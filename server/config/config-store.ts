import { defineAppConfig } from '@nocobase/app-server/config';

/**
 * Application change: the framework turns its runtime configuration store on by default (`database`). This application
 * keeps it off, as before, so that `config.yml` and the environment alone decide its settings; `config.store.type` or
 * `APP_CONFIG_STORE` turns it on for a deployment.
 */
export default defineAppConfig({
  defaults: { store: { type: 'none' } },
});
