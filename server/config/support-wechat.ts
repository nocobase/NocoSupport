import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SupportWechatConfig {
  /** Where the API is, in place of WeCom's own: for tests. */
  readonly apiBase?: string;
}

const supportWechat: AppConfigFactory<SupportWechatConfig> = defineAppConfig({
  defaults: () => ({}),
});

export default supportWechat;
