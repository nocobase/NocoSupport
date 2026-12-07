import type { LinearResource } from './en-US.js';

const zhTW: LinearResource = {
  connection: {
    title: 'Linear',
    description:
      '記錄可以跟隨的 Linear Issue：標題、描述和狀態都從 Linear 讀取。',
  },
  capabilities: {
    issues: '追蹤 Issue 的變化，並在團隊中新建 Issue。',
  },
  setup: {
    token:
      '在 Linear 的 Settings › Account › Security & access 中建立個人 API 金鑰：',
    settingsPage: 'Linear 安全設定',
    webhook:
      '在 Linear 的 Settings › API › Webhooks 中新增 Webhook，位址為本應用位址加上 {{endpoint}}，事件選擇 Issue。',
    secret:
      '複製 Linear 為該 Webhook 顯示的簽署密鑰。Webhook 可選：沒有它時，Issue 每隔幾分鐘重新讀取一次。',
    endpointLater: '儲存後顯示的位址',
    save: '在這裡填入 API 金鑰和簽署密鑰並儲存；「測試」會用 Linear 檢查金鑰。',
  },
  form: {
    webhook:
      '設定後，Issue 的變化幾秒內就會同步過來；不設定時，已關聯的 Issue 每隔幾分鐘定時重新讀取一次。',
    token: 'API 金鑰',
    tokenHint: '加密保存，不會再次顯示。',
    webhookSecret: 'Webhook 簽署密鑰',
    webhookSecretHint: 'Linear 為該 Webhook 產生、用來簽署每次推送的密鑰。',
  },
};

export default zhTW;
