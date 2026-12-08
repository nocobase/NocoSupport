import type { WhatsappResource } from './en-US.js';

const zhTW: WhatsappResource = {
  connection: {
    title: 'WhatsApp',
    description:
      'Meta Cloud API 上的 WhatsApp Business 號碼：用戶傳訊息給它，並在同一個號碼收到回覆。',
    account: '號碼',
  },
  capabilities: {
    messaging: '接收傳到這個號碼的訊息，並用它回覆。',
  },
  setup: {
    create: '在 Meta 開發者後台建立 Business 類型的應用程式，並加入 WhatsApp。',
    portal: 'Meta 開發者後台',
    number:
      '在 WhatsApp › API Setup 頁複製電話號碼 ID（不是電話號碼本身）與 WhatsApp Business 帳號 ID；不填帳號 ID 則不同步訊息範本。',
    token: '建立系統使用者，產生可管理該帳號並傳送訊息的永久存取權杖。',
    secret:
      '在「應用程式設定 › 基本資料」頁複製應用程式密鑰：它用來確認每次 Webhook 推送確實來自 Meta。',
    webhook:
      '自訂一個驗證權杖，再用應用程式提供的回呼網址與這個權杖訂閱 messages 事件。',
  },
  form: {
    phoneNumberId: '電話號碼 ID',
    wabaId: 'WhatsApp Business 帳號 ID',
    accessToken: '存取權杖',
    appSecret: '應用程式密鑰',
    verifyToken: '驗證權杖',
    number: '號碼',
  },
};

export default zhTW;
