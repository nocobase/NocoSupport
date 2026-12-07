import type { GithubResource } from './en-US.js';

const zhCN: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      '通过令牌使用一个 GitHub 账号的访问权限：记录可以跟随它的 Issue 和 Pull Request，应用也可以读取它的仓库代码、版本和文件。',
  },
  capabilities: {
    issues: '跟踪 Issue 的变化和评论，并在仓库里新建 Issue。',
    pullRequests: '跟踪 PR 的变化和评论。',
    code: '读取仓库的代码、文件、提交和发布，例如供智能体查阅。',
  },
  setup: {
    token: '为需要的仓库创建一个细粒度个人访问令牌，授予 {{permissions}}：',
    tokensPage: 'GitHub 令牌设置',
    webhook:
      '在每个仓库的 Settings › Webhooks 中添加 Webhook，地址为本应用地址加上 {{endpoint}}，内容类型 application/json，密钥填下方“Webhook 密钥”生成的那段。',
    events:
      '选择“Let me select individual events”，勾选 {{events}}。Webhook 可选：没有它时，已关联的 Issue 和 PR 每隔几分钟重新读取一次。',
    endpointLater: '保存后显示的地址',
    save: '在这里填入令牌和同一个密钥并保存，保存时会自动向 GitHub 核对令牌。',
    saveToken:
      '在这里填入令牌并保存，保存时会向 GitHub 核对令牌和各项功能需要的权限。',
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
      '配置后，Issue 和 PR 的变化几秒内就会同步过来；不配置时，已关联的 Issue 和 PR 每隔几分钟定时重新读取一次。',
    token: '令牌',
    tokenHint: '加密保存，不会再次显示。',
    webhookSecret: 'Webhook 密钥',
    webhookSecretHint:
      'GitHub 签名每次推送所用的密钥，两处填写相同：在这里点“生成”，再复制到 GitHub。',
    repositories: '可访问的仓库',
    repositoriesNone:
      '令牌还不能访问任何仓库。在令牌设置里选择仓库，然后保存或测试连接。',
    repositoriesHint: '令牌能访问的仓库，最多 100 个，保存或测试连接时更新。',
  },
};

export default zhCN;
