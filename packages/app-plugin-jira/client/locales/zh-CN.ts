import type { JiraResource } from './en-US.js';

const zhCN: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      '记录可以跟随的 Jira Cloud 工作项：摘要、描述和状态都从 Jira 读取。',
  },
  setup: {
    token: '以连接所代表的账号登录 Atlassian，并创建一个 API 令牌：',
    tokensPage: 'Atlassian API 令牌',
    webhook:
      '在 Jira 的 设置 › 系统 › WebHooks 中创建 Webhook，地址为本应用地址加上 {{endpoint}}，并设置一个你自己的密钥。',
    events:
      '勾选“问题”的创建、更新和删除事件。Webhook 可选：没有它时，工作项每隔几分钟重新读取一次。',
    endpointLater: '保存后显示的地址',
    save: '在这里填入站点、账号邮箱、令牌和同一个密钥并保存；“测试”会登录 Jira 检查。',
  },
  form: {
    site: '站点',
    siteHint: '你的 Jira Cloud 站点，例如 acme.atlassian.net。',
    email: '账号邮箱',
    emailHint: 'API 令牌所属账号的邮箱。',
    token: 'API 令牌',
    tokenHint: '加密保存，不会再次显示。',
    webhookSecret: 'Webhook 密钥',
    webhookSecretHint:
      'Jira 签名每次推送所用的密钥；任意一段足够长的随机文本，两处填写相同。',
  },
};

export default zhCN;
