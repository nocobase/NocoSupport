import {
  defineAppConfig,
  envBoolean,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

/** The `slack` configuration section. */
export interface SlackConfig {
  /** Opens the Socket Mode connection on start. Turn it off on a process that should not receive Slack's events. */
  readonly socketMode?: boolean;
  /** Where the Slack API is, in place of Slack's own: for tests. */
  readonly apiUrl?: string;
}

/** The factory an application registers as its `slack` configuration section. */
export function defineSlackConfig(): AppConfigFactory<SlackConfig> {
  return defineAppConfig<SlackConfig>({
    env: {
      SLACK_SOCKET_MODE: envBoolean('socketMode', {
        description:
          'Opens the Socket Mode connection to Slack on start; on by default.',
        required: false,
      }),
    },
    defaults: () => ({ socketMode: true }),
    validate(value, context) {
      if (value.apiUrl !== undefined && typeof value.apiUrl !== 'string')
        context.error('apiUrl', 'must be a URL.');
    },
  });
}
