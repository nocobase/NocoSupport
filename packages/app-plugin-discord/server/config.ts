import {
  defineAppConfig,
  envBoolean,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

/** The `discord` configuration section. */
export interface DiscordConfig {
  /** Opens the Gateway connection on start. Turn it off on a process that should not receive Discord's events. */
  readonly gateway?: boolean;
  /** Where the Discord API is, in place of Discord's own: for tests. */
  readonly apiUrl?: string;
}

/** The factory an application registers as its `discord` configuration section. */
export function defineDiscordConfig(): AppConfigFactory<DiscordConfig> {
  return defineAppConfig<DiscordConfig>({
    env: {
      DISCORD_GATEWAY: envBoolean('gateway', {
        description:
          'Opens the Gateway connection to Discord on start; on by default.',
        required: false,
      }),
    },
    defaults: () => ({ gateway: true }),
    validate(value, context) {
      if (value.apiUrl !== undefined && typeof value.apiUrl !== 'string')
        context.error('apiUrl', 'must be a URL.');
    },
  });
}
