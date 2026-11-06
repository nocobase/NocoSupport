import {
  defineAppConfig,
  envBoolean,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SupportSlackConfig {
  /** Opens the Socket Mode connection on start. Turn it off on a process that should not receive Slack's events. */
  readonly socketMode?: boolean;
  /** Where the Slack API is, in place of Slack's own: for tests. */
  readonly apiUrl?: string;
}

const supportSlack: AppConfigFactory<SupportSlackConfig> = defineAppConfig({
  env: {
    SUPPORT_SLACK_SOCKET_MODE: envBoolean('socketMode', {
      description:
        'Opens the Socket Mode connection to Slack on start; on by default.',
      required: false,
    }),
  },
  defaults: () => ({ socketMode: true }),
});

export default supportSlack;
