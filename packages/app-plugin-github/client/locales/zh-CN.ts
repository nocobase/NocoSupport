import type { GithubResource } from './en-US.js';

const zhCN: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      '记录可以跟随的 GitHub Issue 和 Pull Request：标题、描述和状态都从 GitHub 读取。',
  },
  setup: {
    token:
      '创建一个细粒度个人访问令牌，在需要的仓库上授予 Issues 读写权限（读取代码还需 Contents 只读）：',
    tokensPage: 'GitHub 令牌设置',
    webhook:
      '在每个仓库的 Settings › Webhooks 中添加 Webhook，地址为本应用地址加上 {{endpoint}}，内容类型 application/json，并设置一个你自己的密钥。',
    events:
      '选择“Let me select individual events”，勾选 Issues 和 Pull requests。Webhook 可选：没有它时，Issue 每隔几分钟重新读取一次。',
    endpointLater: '保存后显示的地址',
    save: '在这里填入令牌和同一个密钥并保存；“测试”会用 GitHub 检查令牌。',
  },
  form: {
    token: '令牌',
    tokenHint: '加密保存，不会再次显示。',
    webhookSecret: 'Webhook 密钥',
    webhookSecretHint:
      'GitHub 签名每次推送所用的密钥；任意一段足够长的随机文本，两处填写相同。',
  },
};

export default zhCN;
