import type { DiscordResource } from './en-US.js';

const zhCN: DiscordResource = {
  messaging: {
    thread: '子区',
  },
  connection: {
    title: 'Discord 机器人',
    account: '机器人',
    description: 'Discord 机器人：用户在频道里 @机器人，在它开的子区里沟通。',
    servers_one: '{{count}} 个服务器',
    servers_other: '{{count}} 个服务器',
  },
  capabilities: {
    messaging: '接收 @机器人的消息，并在子区里回复。',
    notifications: '往服务器的频道发送通知。',
  },
  webhook: {
    title: 'Discord Webhook',
    account: 'Webhook',
    description: 'Discord 频道的 Webhook：通知发到这个频道。',
    capability: '往这个 Webhook 所在的频道发送通知。',
    url: 'Webhook 地址',
    setup: {
      open: '在 Discord 里打开频道的“编辑频道 › 整合 › Webhook”。',
      create: '点“新 Webhook”，再点“复制 Webhook URL”。',
      save: '粘贴到这里并保存，保存时会自动向 Discord 核对。',
    },
  },
  setup: {
    create:
      '在 Discord 开发者后台新建应用，到“Bot”页点“Reset Token”，复制 Token。',
    portal: 'Discord 开发者后台',
    intent: '在同一页打开“Message Content Intent”，否则机器人读不到消息。',
    roles:
      '选填：在 Discord 设置里打开开发者模式，右键点身份组复制 ID 填到下方，多个用逗号分隔；持有这些身份组的人算内部成员。',
    save: '把 Token 填到下方并保存，保存时会向 Discord 核对。',
    invite: '用下方的邀请链接把机器人加到服务器。',
    notifications:
      '机器人早已在服务器里的话，要在发通知的频道里允许它“发送消息”和“嵌入链接”。',
  },
  form: {
    botToken: 'Bot Token',
    staffRoles: '内部成员的身份组 ID',
    staffRolesInvalid: '身份组 ID 是 17 到 20 位数字',
    servers: '所在服务器',
    serversNone: '还没有加入任何服务器，用下方的邀请链接添加机器人。',
    serversHint:
      '保存或测试连接时更新。用邀请链接把机器人加入服务器，添加时会自动勾选它需要的权限。',
    invite: '邀请链接',
    inviteHint:
      '用邀请链接把机器人加入服务器，添加时会自动勾选它需要的权限。机器人可以加入多个服务器。',
  },
};

export default zhCN;
