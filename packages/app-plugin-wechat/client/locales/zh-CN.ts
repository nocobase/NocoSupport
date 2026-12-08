import type { WechatResource } from './en-US.js';

const zhCN: WechatResource = {
  connection: {
    title: '企业微信',
    description:
      '通过企业微信自建应用接入微信客服：客户在微信里给你的客服账号发消息。',
    account: '企业',
    accounts_one: '{{count}} 个客服账号',
    accounts_other: '{{count}} 个客服账号',
  },
  capabilities: {
    messaging: '接收客户在微信里发给客服账号的消息，并回复。',
  },
  setup: {
    api: '在企业微信管理后台打开“应用管理 → 微信客服 → API”，选择可调用接口的自建应用，再把要接入的客服账号交给它管理。',
    console: '企业微信管理后台',
    corpId: '在“我的企业 → 企业信息”最下方复制企业 ID。',
    secret:
      '在“应用管理 → 自建”里打开这个应用，复制它的 Secret；它的可见范围要包含负责接待的同事。',
    callback:
      '选填：在应用的“接收消息 → 设置 API 接收”里随机生成 Token 和 EncodingAESKey，填到这里。',
    url: 'URL 填接入应用为企业微信提供的地址：企业微信会用 GET 请求校验 URL，而下方的 Webhook 地址不应答该请求。',
    ip: '在应用的“企业可信 IP”里填这台服务器的公网 IP，否则调用会报 60020。',
  },
  form: {
    webhook:
      '配置后，客户的新消息几秒内就会收到；不配置时，每 10 分钟拉取一次。',
    corpId: '企业 ID',
    appSecret: '应用 Secret',
    callbackToken: '回调 Token',
    encodingAesKey: 'EncodingAESKey',
  },
};

export default zhCN;
