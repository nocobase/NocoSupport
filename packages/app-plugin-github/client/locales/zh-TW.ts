import type { GithubResource } from './en-US.js';

const zhTW: GithubResource = {
  connection: {
    title: 'GitHub',
    description: '透過權杖連接一個 GitHub 帳號，使用它能存取的儲存庫。',
    repositories_one: '{{count}} 個儲存庫',
    repositories_other: '{{count}} 個儲存庫',
  },
  capabilities: {
    issues: '追蹤 Issue 的變化和留言，並在儲存庫中新建 Issue。',
    pullRequests: '追蹤 PR 的變化和留言。',
    code: '讀取儲存庫的程式碼、檔案、提交和發行，例如供智慧代理查閱。',
  },
  setup: {
    token:
      '在 {{page}}中為需要的儲存庫建立一個細粒度個人存取權杖，授予 {{permissions}}，填入下方的「權杖」。',
    tokensPage: 'GitHub 權杖設定',
    webhook:
      '（選填）在每個儲存庫的 Settings › Webhooks 中新增 Webhook：位址為本應用位址加上 {{endpoint}}，內容類型 application/json，密鑰用下方「Webhook 密鑰」產生後複製過去；事件選「Let me select individual events」，勾選 {{events}}。',
    endpointLater: '儲存後顯示的位址',
    permissions: {
      issues: 'Issues 讀寫',
      pullRequests: 'Pull requests 唯讀',
      code: 'Contents 唯讀',
      metadata: 'Metadata 唯讀',
    },
    permissionsSeparator: '、',
  },
  form: {
    webhook:
      '設定後，Issue 和 PR 的變化和留言幾秒內就會同步過來；不設定時，已關聯的 Issue 和 PR 每隔幾分鐘定時重新讀取一次。',
    token: '權杖',
    webhookSecret: 'Webhook 密鑰',
    repositories: '可存取的儲存庫',
    repositoriesNone:
      '權杖還不能存取任何儲存庫。在權杖設定裡選擇儲存庫，然後儲存或測試連線。',
    repositoriesHint: '權杖能存取的儲存庫，最多 100 個，儲存或測試連線時更新。',
  },
};

export default zhTW;
