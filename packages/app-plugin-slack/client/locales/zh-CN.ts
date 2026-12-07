import type { SlackResource } from './en-US.js';

const zhCN: SlackResource = {
  messaging: {
    thread: '消息列',
  },
  connection: {
    title: 'Slack',
    account: '机器人',
    description:
      'Socket Mode 的 Slack 应用：用户在频道里 @机器人，在那条消息的消息列里沟通。',
  },
  capabilities: {
    messaging: '接收 @机器人的消息，并在消息列里回复。',
  },
  setup: {
    create: '用清单创建应用，粘贴下面这段：',
    apps: 'Slack 应用后台',
    appToken:
      '在 Basic Information 里生成带 connections:write 权限的 App-Level Token（以 xapp- 开头）。',
    install: '把应用安装到工作区，复制 Bot User OAuth Token（以 xoxb- 开头）。',
    save: '把两个 Token 填到这里并保存，保存时会自动向 Slack 核对。',
    invite: '把机器人邀请到要使用它的每个频道。',
  },
  form: {
    botToken: 'Bot Token',
    botTokenHint:
      'Bot User OAuth Token，以 xoxb- 开头。加密保存，保存后不再显示。',
    appToken: 'App-Level Token',
    appTokenHint:
      '需要 connections:write 权限，以 xapp- 开头。加密保存，保存后不再显示。',
    channels: '所在频道',
    channelsNone:
      '还没有加入任何频道。在频道里输入 /invite 加机器人名称邀请它，保存或测试连接后更新。',
    channelsHint:
      '保存或测试连接时更新。在频道里输入 /invite 加机器人名称，把机器人邀请进来。',
  },
};

export default zhCN;
