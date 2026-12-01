import {
  defineAppConfig,
  envBoolean,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

/** The `feishu` configuration section. */
export interface FeishuConfig {
  /** Opens the long connection on start. Turn it off on a process that should not receive Feishu's events. */
  readonly longConnection?: boolean;
  /** Where the Feishu API is, in place of the connection's domain: for tests. */
  readonly baseUrl?: string;
}

/** The factory an application registers as its `feishu` configuration section. */
export function defineFeishuConfig(): AppConfigFactory<FeishuConfig> {
  return defineAppConfig<FeishuConfig>({
    env: {
      FEISHU_LONG_CONNECTION: envBoolean('longConnection', {
        description:
          'Opens the long connection to Feishu on start; on by default.',
        required: false,
      }),
    },
    defaults: () => ({ longConnection: true }),
    validate(value, context) {
      if (value.baseUrl !== undefined && typeof value.baseUrl !== 'string')
        context.error('baseUrl', 'must be a URL.');
    },
  });
}
