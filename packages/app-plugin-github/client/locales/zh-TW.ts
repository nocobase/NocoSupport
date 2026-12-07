import type { GithubResource } from './en-US.js';

const zhTW: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      '透過權杖使用一個 GitHub 帳號的存取權限：記錄可以跟隨它的 Issue 和 Pull Request，應用也可以讀取它的儲存庫程式碼、版本和檔案。',
  },
  capabilities: {
    issues: '追蹤 Issue 的變化和留言，並在儲存庫中新建 Issue。',
    pullRequests: '追蹤 PR 的變化和留言。',
    code: '讀取儲存庫的程式碼、檔案、提交和發行，例如供智慧代理查閱。',
  },
  setup: {
    token: '為需要的儲存庫建立一個細粒度個人存取權杖，授予 {{permissions}}：',
    tokensPage: 'GitHub 權杖設定',
    webhook:
      '在每個儲存庫的 Settings › Webhooks 中新增 Webhook，位址為本應用位址加上 {{endpoint}}，內容類型 application/json，密鑰填下方「Webhook 密鑰」產生的那段。',
    events:
      '選擇「Let me select individual events」，勾選 {{events}}。Webhook 可選：沒有它時，已關聯的 Issue 和 PR 每隔幾分鐘重新讀取一次。',
    endpointLater: '儲存後顯示的位址',
    save: '在這裡填入權杖和同一個密鑰並儲存，儲存時會自動向 GitHub 核對權杖。',
    saveToken:
      '在這裡填入權杖並儲存，儲存時會向 GitHub 核對權杖和各項功能需要的權限。',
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
      '設定後，Issue 和 PR 的變化幾秒內就會同步過來；不設定時，已關聯的 Issue 和 PR 每隔幾分鐘定時重新讀取一次。',
    token: '權杖',
    tokenHint: '加密保存，不會再次顯示。',
    webhookSecret: 'Webhook 密鑰',
    webhookSecretHint:
      'GitHub 簽署每次推送所用的密鑰，兩處填寫相同：在這裡點「產生」，再複製到 GitHub。',
    repositories: '可存取的儲存庫',
    repositoriesNone:
      '權杖還不能存取任何儲存庫。在權杖設定裡選擇儲存庫，然後儲存或測試連線。',
    repositoriesHint: '權杖能存取的儲存庫，最多 100 個，儲存或測試連線時更新。',
  },
};

export default zhTW;
