import type { LinearResource } from './en-US.js';

const zhCN: LinearResource = {
  connection: {
    title: 'Linear',
    description:
      '记录可以跟随的 Linear Issue：标题、描述和状态都从 Linear 读取。',
  },
  capabilities: {
    issues: '跟踪 Issue 的变化，并在团队里新建 Issue。',
  },
  setup: {
    token:
      '在 Linear 的 Settings › Account › Security & access 中创建个人 API 密钥：',
    settingsPage: 'Linear 安全设置',
    webhook:
      '在 Linear 的 Settings › API › Webhooks 中添加 Webhook，地址为本应用地址加上 {{endpoint}}，事件选择 Issue。',
    secret:
      '复制 Linear 为该 Webhook 显示的签名密钥。Webhook 可选：没有它时，Issue 每隔几分钟重新读取一次。',
    endpointLater: '保存后显示的地址',
    save: '在这里填入 API 密钥和签名密钥并保存；“测试”会用 Linear 检查密钥。',
  },
  form: {
    webhook:
      '配置后，Issue 的变化几秒内就会同步过来；不配置时，已关联的 Issue 每隔几分钟定时重新读取一次。',
    token: 'API 密钥',
    tokenHint: '加密保存，不会再次显示。',
    webhookSecret: 'Webhook 签名密钥',
    webhookSecretHint: 'Linear 为该 Webhook 生成、用来签名每次推送的密钥。',
  },
};

export default zhCN;
