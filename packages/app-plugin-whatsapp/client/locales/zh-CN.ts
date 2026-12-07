import type { WhatsappResource } from './en-US.js';

const zhCN: WhatsappResource = {
  connection: {
    title: 'WhatsApp',
    description:
      'Meta Cloud API 上的 WhatsApp Business 号码：用户给它发消息，在同一个号码上收到回复。',
    account: '号码',
  },
  capabilities: {
    messaging: '接收发到这个号码的消息，并用它回复。',
  },
  setup: {
    create: '在 Meta 开发者后台创建 Business 类型的应用，并添加 WhatsApp：',
    portal: 'Meta 开发者后台',
    number:
      '在 WhatsApp › API Setup 页复制电话号码 ID 和 WhatsApp Business 账户 ID。',
    token: '创建一个系统用户，生成能管理该账户并发消息的永久访问令牌。',
    secret:
      '在“应用设置 › 基本”页复制应用密钥：它用来确认每次 Webhook 推送确实来自 Meta。',
    webhook:
      '自拟一个验证令牌，然后用应用给出的回调地址和这个令牌订阅 messages 事件。',
  },
  form: {
    phoneNumberId: '电话号码 ID',
    phoneNumberIdHint: 'Meta 里这个号码的 ID，不是电话号码本身。',
    wabaId: 'WhatsApp Business 账户 ID',
    wabaIdHint: '消息模板从这个账户读取；不填则不同步模板。',
    accessToken: '访问令牌',
    accessTokenHint: '系统用户的永久令牌。加密保存，保存后不再显示。',
    appSecret: '应用密钥',
    appSecretHint:
      '用来校验每次 Webhook 推送的签名。加密保存，保存后不再显示。',
    verifyToken: '验证令牌',
    verifyTokenHint: 'Meta 校验 Webhook 地址时要出示的令牌。加密保存。',
    number: '号码',
    numberHint: '上次测试时 Meta 给出的名称和号码。',
  },
};

export default zhCN;
