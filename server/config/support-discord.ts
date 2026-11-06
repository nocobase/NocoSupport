import {
  defineAppConfig,
  envBoolean,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SupportDiscordConfig {
  /** Opens the Gateway connection on start. Turn it off on a process that should not receive Discord's events. */
  readonly gateway?: boolean;
  /** Where the Discord API is, in place of Discord's own: for tests. */
  readonly apiUrl?: string;
}

const supportDiscord: AppConfigFactory<SupportDiscordConfig> = defineAppConfig({
  env: {
    SUPPORT_DISCORD_GATEWAY: envBoolean('gateway', {
      description:
        'Opens the Gateway connection to Discord on start; on by default.',
      required: false,
    }),
  },
  defaults: () => ({ gateway: true }),
});

export default supportDiscord;
