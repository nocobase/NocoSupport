import type { DiscordResource } from './en-US.js';

const zhTW: DiscordResource = {
  messaging: {
    thread: '討論串',
  },
  connection: {
    title: 'Discord',
    account: '機器人',
    description: 'Discord 機器人：用戶在頻道裡 @機器人，在它開的討論串裡溝通。',
  },
  setup: {
    create: '在 Discord 開發者後台建立應用：',
    portal: 'Discord 開發者後台',
    token: '在「Bot」頁面點「Reset Token」，複製機器人的 Token。',
    intent:
      '在同一頁的 Privileged Gateway Intents 裡開啟「Message Content Intent」，否則機器人讀不到訊息內容。',
    save: '把 Token 填到這裡並儲存，儲存時會自動向 Discord 核對。',
    invite: '測試通過後，用下方的邀請連結把機器人加到伺服器。',
    roleId:
      '要填內部成員的身分組，在 Discord 設定裡開啟開發者模式，再右鍵點身分組複製 ID。',
  },
  form: {
    botToken: 'Bot Token',
    botTokenHint: '加密儲存，儲存後不再顯示。',
    staffRoles: '內部成員的身分組',
    staffRolesHint:
      '填身分組 ID，用逗號分隔。持有這些身分組的人算作內部成員；留空時所有人都算外部人員。',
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
