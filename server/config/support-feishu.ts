import {
  defineAppConfig,
  envBoolean,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SupportFeishuConfig {
  /** Opens the long connection on start. Turn it off on a process that should not receive Feishu's events. */
  readonly longConnection?: boolean;
  /** Where the Feishu API is, in place of the chosen domain: for tests. */
  readonly baseUrl?: string;
}

const supportFeishu: AppConfigFactory<SupportFeishuConfig> = defineAppConfig({
  env: {
    SUPPORT_FEISHU_LONG_CONNECTION: envBoolean('longConnection', {
      description:
        'Opens the long connection to Feishu on start; on by default.',
      required: false,
    }),
  },
  defaults: () => ({ longConnection: true }),
});

export default supportFeishu;
