import type { WechatResource } from './en-US.js';

const zhTW: WechatResource = {
  connection: {
    title: '企業微信',
    description:
      '透過企業微信自建應用接入微信客服：客戶在微信裡給你的客服帳號發訊息。',
    account: '企業',
    accounts_one: '{{count}} 個客服帳號',
    accounts_other: '{{count}} 個客服帳號',
  },
  capabilities: {
    messaging: '接收客戶在微信裡發給客服帳號的訊息，並回覆。',
  },
  setup: {
    api: '在企業微信管理後台開啟「應用管理 → 微信客服」，點「API」，選一個自建應用來調用，並把要接入的客服帳號綁定給它。',
    console: '企業微信管理後台',
    corpId: '在「我的企業 → 企業資訊」最下方複製企業 ID。',
    secret:
      '在「應用管理 → 自建」裡開啟這個應用，複製它的 Secret；它的可見範圍要包含負責接待的同事。',
    callback:
      '在應用的「接收訊息 → 設定 API 接收」裡隨機產生 Token 和 EncodingAESKey，填到這裡，並設定下面的 URL。',
    ip: '在應用的「企業可信 IP」裡填這台伺服器的公網 IP，否則調用會報 60020。',
  },
  form: {
    corpId: '企業 ID',
    appSecret: '應用 Secret',
    secretHint: '加密保存，保存後不再顯示。',
    callbackToken: '回調 Token',
    encodingAesKey: 'EncodingAESKey',
    callbackHint: '與應用「API 接收」設定裡的一致，加密保存。',
    callbackUrl: '回調 URL',
    callbackUrlHint:
      '儲存後，企業微信會把回調 POST 到 /api/connections/{連線 ID}/webhook。企業微信還會用 GET 請求校驗位址，這個位址不回應該請求：接入企業微信的應用需要給企業微信一個能回應校驗的自有位址。',
  },
};

export default zhTW;
