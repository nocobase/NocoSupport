import type { GithubResource } from './en-US.js';

const zhTW: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      '記錄可以跟隨的 GitHub Issue 和 Pull Request：標題、描述和狀態都從 GitHub 讀取。',
  },
  setup: {
    token:
      '建立一個細粒度個人存取權杖，在需要的儲存庫上授予 Issues 讀寫權限（讀取程式碼還需 Contents 唯讀）：',
    tokensPage: 'GitHub 權杖設定',
    webhook:
      '在每個儲存庫的 Settings › Webhooks 中新增 Webhook，位址為本應用位址加上 {{endpoint}}，內容類型 application/json，並設定一個你自己的密鑰。',
    events:
      '選擇「Let me select individual events」，勾選 Issues 和 Pull requests。Webhook 可選：沒有它時，Issue 每隔幾分鐘重新讀取一次。',
    endpointLater: '儲存後顯示的位址',
    save: '在這裡填入權杖和同一個密鑰並儲存；「測試」會用 GitHub 檢查權杖。',
  },
  form: {
    token: '權杖',
    tokenHint: '加密保存，不會再次顯示。',
    webhookSecret: 'Webhook 密鑰',
    webhookSecretHint:
      'GitHub 簽署每次推送所用的密鑰；任意一段足夠長的隨機文字，兩處填寫相同。',
  },
};

export default zhTW;
