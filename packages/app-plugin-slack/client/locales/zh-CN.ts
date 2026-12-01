import type { SlackResource } from './en-US.js';

const zhCN: SlackResource = {
  connection: {
    title: 'Slack',
    description:
      'Socket Mode 的 Slack 应用：客户在频道里 @机器人，在那条消息的话题里沟通。',
  },
  setup: {
    create: '用清单创建应用，粘贴下面这段：',
    apps: 'Slack 应用后台',
    appToken:
      '在 Basic Information 里生成带 connections:write 权限的 App-Level Token（以 xapp- 开头）。',
    install: '把应用安装到工作区，复制 Bot User OAuth Token（以 xoxb- 开头）。',
    save: '把两个 Token 填到这里并保存，点“测试”向 Slack 核对。',
    invite: '把机器人邀请到需要接待客户的每个频道。',
  },
  form: {
    botToken: 'Bot Token',
    botTokenHint:
      'Bot User OAuth Token，以 xoxb- 开头。加密保存，保存后不再显示。',
    appToken: 'App-Level Token',
    appTokenHint:
      '需要 connections:write 权限，以 xapp- 开头。加密保存，保存后不再显示。',
    workspace: '工作区：{{name}}',
  },
};

export default zhCN;
