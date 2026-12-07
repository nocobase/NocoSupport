import type { JiraResource } from './en-US.js';

const zhTW: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      '記錄可以跟隨的 Jira Cloud 工作項目：摘要、描述和狀態都從 Jira 讀取。',
  },
  capabilities: {
    issues: '追蹤工作項目的變化，並在專案中新建工作項目。',
  },
  setup: {
    token: '以連線所代表的帳號登入 Atlassian，並建立一個 API 權杖：',
    tokensPage: 'Atlassian API 權杖',
    webhook:
      '在 Jira 的 設定 › 系統 › WebHooks 中建立 Webhook，位址為本應用位址加上 {{endpoint}}，密鑰填下方「Webhook 密鑰」產生的那段。',
    events:
      '勾選「問題」的建立、更新和刪除事件。Webhook 可選：沒有它時，工作項目每隔幾分鐘重新讀取一次。',
    endpointLater: '儲存後顯示的位址',
    save: '在這裡填入網站、帳號電子郵件、權杖和同一個密鑰並儲存；「測試」會登入 Jira 檢查。',
  },
  form: {
    webhook:
      '設定後，工作項目的變化幾秒內就會同步過來；不設定時，已關聯的工作項目每隔幾分鐘定時重新讀取一次。',
    site: '網站',
    siteHint: '你的 Jira Cloud 網站，例如 acme.atlassian.net。',
    email: '帳號電子郵件',
    emailHint: 'API 權杖所屬帳號的電子郵件。',
    token: 'API 權杖',
    tokenHint: '加密保存，不會再次顯示。',
    webhookSecret: 'Webhook 密鑰',
    webhookSecretHint:
      'Jira 簽署每次推送所用的密鑰，兩處填寫相同：在這裡點「產生」，再複製到 Jira。',
  },
};

export default zhTW;
