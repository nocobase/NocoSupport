import type { SlackResource } from './en-US.js';

const zhTW: SlackResource = {
  connection: {
    title: 'Slack',
    description:
      'Socket Mode 的 Slack 應用：客戶在頻道裡 @機器人，在那則訊息的討論串裡溝通。',
  },
  setup: {
    create: '用清單建立應用，貼上下面這段：',
    apps: 'Slack 應用後台',
    appToken:
      '在 Basic Information 裡產生帶 connections:write 權限的 App-Level Token（以 xapp- 開頭）。',
    install: '把應用安裝到工作區，複製 Bot User OAuth Token（以 xoxb- 開頭）。',
    save: '把兩個 Token 填到這裡並儲存，點「測試」向 Slack 核對。',
    invite: '把機器人邀請到需要接待客戶的每個頻道。',
  },
  form: {
    botToken: 'Bot Token',
    botTokenHint:
      'Bot User OAuth Token，以 xoxb- 開頭。加密儲存，儲存後不再顯示。',
    appToken: 'App-Level Token',
    appTokenHint:
      '需要 connections:write 權限，以 xapp- 開頭。加密儲存，儲存後不再顯示。',
    workspace: '工作區：{{name}}',
  },
};

export default zhTW;
