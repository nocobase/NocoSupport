/** The plugin's translation namespace and the platform id its server registers. */
export const FEISHU_NS = '@nocobase/app-plugin-feishu';
export const FEISHU_PLATFORM = 'feishu';

/** Where a Feishu or Lark app is created and its permissions and events are set, by domain. */
export const DEVELOPER_CONSOLES = {
  feishu: 'https://open.feishu.cn/app',
  lark: 'https://open.larksuite.com/app',
} as const;
