import type { DiscordResource } from './en-US.js';

const zhCN: DiscordResource = {
  messaging: {
    thread: '子区',
  },
  connection: {
    title: 'Discord',
    account: '机器人',
    description: 'Discord 机器人：用户在频道里 @机器人，在它开的子区里沟通。',
  },
  setup: {
    create: '在 Discord 开发者后台创建应用：',
    portal: 'Discord 开发者后台',
    token: '在“Bot”页面点“Reset Token”，复制机器人的 Token。',
    intent:
      '在同一页的 Privileged Gateway Intents 里打开“Message Content Intent”，否则机器人读不到消息内容。',
    save: '把 Token 填到这里并保存，保存时会自动向 Discord 核对。',
    invite: '测试通过后，用下方的邀请链接把机器人加到服务器。',
    roleId:
      '要填内部成员的身份组，在 Discord 设置里打开开发者模式，再右键点身份组复制 ID。',
  },
  form: {
    botToken: 'Bot Token',
    botTokenHint: '加密保存，保存后不再显示。',
    staffRoles: '内部成员的身份组',
    staffRolesHint:
      '填身份组 ID，用逗号分隔。持有这些身份组的人算作内部成员；留空时所有人都算外部人员。',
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
