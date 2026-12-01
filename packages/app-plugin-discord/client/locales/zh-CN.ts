import type { DiscordResource } from './en-US.js';

const zhCN: DiscordResource = {
  connection: {
    title: 'Discord',
    description: 'Discord 机器人：客户在频道里 @机器人，在它开的子区里沟通。',
  },
  setup: {
    create: '在 Discord 开发者后台创建应用：',
    portal: 'Discord 开发者后台',
    token: '在“Bot”页面点“Reset Token”，复制机器人的 Token。',
    intent:
      '在同一页的 Privileged Gateway Intents 里打开“Message Content Intent”，否则机器人读不到消息内容。',
    save: '把 Token 填到这里并保存，点“测试”向 Discord 核对。',
    invite: '保存并测试通过后，打开下方的邀请链接，把机器人加到服务器。',
  },
  form: {
    botToken: 'Bot Token',
    botTokenHint: '加密保存，保存后不再显示。',
    staffRoles: '同事的身份组',
    staffRolesHint:
      '填身份组 ID，用逗号分隔。持有这些身份组的人算作自己人；留空时所有人都算客户。要复制 ID，在 Discord 里打开开发者模式，再右键点身份组。',
    staffRolesInvalid: '身份组 ID 是 17 到 20 位数字',
    invite: '邀请链接',
    inviteHint:
      '把机器人加入服务器，它需要的权限已经带上。机器人可以加入多个服务器。',
  },
};

export default zhCN;
