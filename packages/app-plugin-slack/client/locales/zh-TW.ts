import type { SlackResource } from './en-US.js';

const zhTW: SlackResource = {
  messaging: {
    thread: '討論串',
  },
  connection: {
    title: 'Slack',
    account: '機器人',
    description:
      'Socket Mode 的 Slack 應用：用戶在頻道裡 @機器人，在那則訊息的討論串裡溝通。',
  },
  capabilities: {
    messaging: '接收 @機器人的訊息，並在討論串裡回覆。',
  },
  setup: {
    create: '用清單建立應用，貼上下面這段：',
    apps: 'Slack 應用後台',
    appToken:
      '在 Basic Information 裡產生帶 connections:write 權限的 App-Level Token（以 xapp- 開頭）。',
    install: '把應用安裝到工作區，複製 Bot User OAuth Token（以 xoxb- 開頭）。',
    save: '把兩個 Token 填到這裡並儲存，儲存時會自動向 Slack 核對。',
    invite: '把機器人邀請到要使用它的每個頻道。',
  },
  form: {
    botToken: 'Bot Token',
    botTokenHint:
      'Bot User OAuth Token，以 xoxb- 開頭。加密儲存，儲存後不再顯示。',
    appToken: 'App-Level Token',
    appTokenHint:
      '需要 connections:write 權限，以 xapp- 開頭。加密儲存，儲存後不再顯示。',
    channels: '所在頻道',
    channelsNone:
      '還沒有加入任何頻道。在頻道裡輸入 /invite 加機器人名稱邀請它，儲存或測試連線後更新。',
    channelsHint:
      '儲存或測試連線時更新。在頻道裡輸入 /invite 加機器人名稱，把機器人邀請進來。',
  },
};

export default zhTW;
