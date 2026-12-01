import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

/** The `wechat` configuration section. */
export interface WechatConfig {
  /** Where WeCom's API is, in place of its own (`https://qyapi.weixin.qq.com/cgi-bin`): for tests. */
  readonly apiBase?: string;
  /** Fetches each account's messages on a schedule, for lost callbacks; on by default. */
  readonly schedule?: boolean;
}

/** The factory an application registers as its `wechat` configuration section. */
export function defineWechatConfig(): AppConfigFactory<WechatConfig> {
  return defineAppConfig<WechatConfig>({
    defaults: () => ({ schedule: true }),
    validate(value, context) {
      if (value.apiBase !== undefined && typeof value.apiBase !== 'string')
        context.error('apiBase', 'must be a URL.');
    },
  });
}
