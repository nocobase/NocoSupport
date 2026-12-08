import type { DiscordResource } from './en-US.js';

const zhTW: DiscordResource = {
  messaging: {
    thread: '討論串',
  },
  connection: {
    title: 'Discord 機器人',
    account: '機器人',
    description: 'Discord 機器人：用戶在頻道裡 @機器人，在它開的討論串裡溝通。',
    servers_one: '{{count}} 個伺服器',
    servers_other: '{{count}} 個伺服器',
  },
  capabilities: {
    messaging: '接收 @機器人的訊息，並在討論串裡回覆。',
    notifications: '在伺服器的頻道發送通知。',
  },
  webhook: {
    title: 'Discord Webhook',
    account: 'Webhook',
    description: 'Discord 頻道的 Webhook：通知發到這個頻道。',
    capability: '往這個 Webhook 所在的頻道發送通知。',
    url: 'Webhook 網址',
    setup: {
      open: '在 Discord 開啟頻道的「編輯頻道 › 整合 › Webhook」。',
      create: '點「新 Webhook」，再點「複製 Webhook 網址」。',
      save: '貼到這裡並儲存，儲存時會自動向 Discord 核對。',
    },
  },
  setup: {
    create:
      '在 Discord 開發者後台建立應用，到「Bot」頁點「Reset Token」，複製 Token。',
    portal: 'Discord 開發者後台',
    intent: '在同一頁開啟「Message Content Intent」，否則機器人讀不到訊息。',
    roles:
      '選填：在 Discord 設定裡開啟開發者模式，右鍵點身分組複製 ID 填到下方，多個用逗號分隔；持有這些身分組的人算內部成員。',
    save: '把 Token 填到下方並儲存，儲存時會向 Discord 核對。',
    invite: '用下方的邀請連結把機器人加到伺服器。',
    notifications:
      '機器人早已在伺服器裡的話，要在發通知的頻道裡允許它「傳送訊息」和「嵌入連結」。',
  },
  form: {
    botToken: 'Bot Token',
    staffRoles: '內部成員的身分組 ID',
    staffRolesInvalid: '身分組 ID 是 17 到 20 位數字',
    servers: '所在伺服器',
    serversNone: '還沒有加入任何伺服器，用下方的邀請連結新增機器人。',
    serversHint:
      '儲存或測試連線時更新。用邀請連結把機器人加入伺服器，新增時會自動勾選它需要的權限。',
    invite: '邀請連結',
    inviteHint:
      '用邀請連結把機器人加入伺服器，新增時會自動勾選它需要的權限。機器人可以加入多個伺服器。',
  },
};

export default zhTW;
