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
    api: '在企业微信管理后台打开“应用管理 → 微信客服”，点“API”，选一个自建应用来调用，并把要接入的客服账号绑定给它。',
    console: '企业微信管理后台',
    corpId: '在“我的企业 → 企业信息”最下方复制企业 ID。',
    secret:
      '在“应用管理 → 自建”里打开这个应用，复制它的 Secret；它的可见范围要包含负责接待的同事。',
    callback:
      '在应用的“接收消息 → 设置 API 接收”里随机生成 Token 和 EncodingAESKey，填到这里，并设置下面的 URL。',
    ip: '在应用的“企业可信 IP”里填这台服务器的公网 IP，否则调用会报 60020。',
  },
  form: {
    corpId: '企业 ID',
    appSecret: '应用 Secret',
    secretHint: '加密保存，保存后不再显示。',
    callbackToken: '回调 Token',
    encodingAesKey: 'EncodingAESKey',
    callbackHint: '与应用“API 接收”设置里的一致，加密保存。',
    callbackUrl: '回调 URL',
    callbackUrlHint:
      '保存后，企业微信会把回调 POST 到 /api/connections/{连接 ID}/webhook。企业微信还会用 GET 请求校验地址，这个地址不应答该请求：接入企业微信的应用需要给企业微信一个能应答校验的自有地址。',
  },
};

export default zhCN;
