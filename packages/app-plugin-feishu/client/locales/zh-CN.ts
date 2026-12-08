import type { FeishuResource } from './en-US.js';

const zhCN: FeishuResource = {
  connection: {
    title: '飞书 / Lark',
    account: '机器人',
    description:
      '飞书或 Lark 应用的机器人：用户在群里 @机器人，或在话题群里发起话题，在消息的话题里沟通。',
    groups_one: '{{count}} 个群',
    groups_other: '{{count}} 个群',
  },
  capabilities: {
    messaging: '接收群里 @机器人的消息，并在话题里回复。',
    notifications: '在机器人所在的群里发送通知卡片。',
  },
  setup: {
    create: '在开发者后台创建企业自建应用，并添加机器人能力：',
    console: '开发者后台',
    permissions:
      '在“权限管理”里开通 im:message.group_at_msg:readonly、im:message:send_as_bot、im:chat:readonly、im:message.group_msg、im:resource 和 im:message:readonly。',
    credentials: '在“凭证与基础信息”里复制 App ID 和 App Secret。',
    events:
      '在“事件与回调”里选择使用长连接接收事件，添加 im.message.receive_v1、im.chat.member.bot.added_v1、im.chat.member.bot.deleted_v1、im.chat.disbanded_v1 和 im.chat.updated_v1，然后发布版本。',
    save: '把 App ID 和 App Secret 填到这里并保存，保存时会自动向飞书核对。',
  },
  form: {
    domain: '版本',
    domains: {
      feishu: '飞书',
      lark: 'Lark（国际版）',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: '加密保存，保存后不再显示。',
    longConnectionHint: '事件通过本服务器建立的长连接接收，不需要公网地址。',
    groups: '所在群',
    groupsNone:
      '还没有加入任何群。在飞书群设置的“群机器人”里添加机器人，保存或测试连接后更新。',
    groupsHint:
      '保存或测试连接时更新。在飞书群设置的“群机器人”里把机器人加入群。',
  },
};

export default zhCN;
