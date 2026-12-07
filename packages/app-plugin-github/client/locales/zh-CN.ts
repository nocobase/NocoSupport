import type { GithubResource } from './en-US.js';

const zhCN: GithubResource = {
  connection: {
    title: 'GitHub',
    description: '通过令牌连接一个 GitHub 账号，使用它能访问的仓库。',
    repositories_one: '{{count}} 个仓库',
    repositories_other: '{{count}} 个仓库',
  },
  capabilities: {
    issues: '跟踪 Issue 的变化和评论，并在仓库里新建 Issue。',
    pullRequests: '跟踪 PR 的变化和评论。',
    code: '读取仓库的代码、文件、提交和发布，例如供智能体查阅。',
  },
  setup: {
    token:
      '在 {{page}}中为需要的仓库创建一个细粒度个人访问令牌，授予 {{permissions}}，填入下方的“令牌”。',
    tokensPage: 'GitHub 令牌设置',
    webhook:
      '（可选）在每个仓库的 Settings › Webhooks 中添加 Webhook：地址为本应用地址加上 {{endpoint}}，内容类型 application/json，密钥用下方“Webhook 密钥”生成后复制过去；事件选“Let me select individual events”，勾选 {{events}}。',
    endpointLater: '保存后显示的地址',
    permissions: {
      issues: 'Issues 读写',
      pullRequests: 'Pull requests 只读',
      code: 'Contents 只读',
      metadata: 'Metadata 只读',
    },
    permissionsSeparator: '、',
  },
  form: {
    webhook:
      '配置后，Issue 和 PR 的变化和评论几秒内就会同步过来；不配置时，已关联的 Issue 和 PR 每隔几分钟定时重新读取一次。',
    token: '令牌',
    webhookSecret: 'Webhook 密钥',
    repositories: '可访问的仓库',
    repositoriesNone:
      '令牌还不能访问任何仓库。在令牌设置里选择仓库，然后保存或测试连接。',
    repositoriesHint: '令牌能访问的仓库，最多 100 个，保存或测试连接时更新。',
  },
};

export default zhCN;
