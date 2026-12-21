import { defineAppConfig } from '@nocobase/app-server/config';

/**
 * Application change: of the settings the framework and plugins could save at runtime, only System settings ›
 * Appearance (`client` and `i18n.defaultLocale`) is saved here, in the configuration store on the default database.
 * Every other section stays locked, so `config.yml` and the environment alone decide it, as they always have; its
 * settings page shows it read-only. A deployment that sets `config.locked` replaces this list.
 * `tests/server/appearance-settings.test.ts` lists what can be changed, and fails when an upgrade adds to it.
 */
export default defineAppConfig({
  defaults: {
    store: { type: 'database' },
    locked: [
      'agents',
      'api',
      'apiKeys',
      'audit',
      'auth',
      'concurrency',
      'drive',
      'logging',
      'mail',
      'mailers',
      'notification',
      'scheduler',
      'users',
    ],
  },
});
