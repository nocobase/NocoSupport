import type { StudioResource } from './en-US.js';

const zhTW: StudioResource = {
  connection: {
    title: 'NocoBase Studio',
    description:
      '記錄可以跟隨的 NocoBase Studio Issue：標題、描述和狀態每隔幾分鐘從 Studio 讀取一次，因為 Studio 不傳送 Webhook。',
  },
  capabilities: {
    issues: '追蹤 Issue 的變化，並在專案中新建 Issue。',
  },
  setup: {
    key: '在 Studio 的「設定 › API 金鑰」中建立一個 API 金鑰。個人金鑰以該人的身分建立 Issue；組織金鑰需要在下方填寫預設負責人。',
    server:
      '填寫 Studio 伺服器位址，包含應用路徑，例如 studio.example.com/main。',
    owner:
      '可選：填寫一位 Studio 使用者的 ID，Issue 對應的人在 Studio 沒有相同電子郵件的帳號時，由該使用者負責新 Issue；留空則由金鑰所屬的人負責。',
    save: '儲存；「測試」會向伺服器確認金鑰屬於誰。',
  },
  form: {
    server: '伺服器位址',
    serverInvalid: '請填寫伺服器位址，例如 studio.example.com/main。',
    token: 'API 金鑰',
    defaultOwner: '預設負責人',
  },
};

export default zhTW;
