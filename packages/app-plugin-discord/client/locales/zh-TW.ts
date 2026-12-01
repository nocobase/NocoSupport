import type { DiscordResource } from './en-US.js';

const zhTW: DiscordResource = {
  connection: {
    title: 'Discord',
    description: 'Discord 機器人：客戶在頻道裡 @機器人，在它開的討論串裡溝通。',
  },
  setup: {
    create: '在 Discord 開發者後台建立應用：',
    portal: 'Discord 開發者後台',
    token: '在「Bot」頁面點「Reset Token」，複製機器人的 Token。',
    intent:
      '在同一頁的 Privileged Gateway Intents 裡開啟「Message Content Intent」，否則機器人讀不到訊息內容。',
    save: '把 Token 填到這裡並儲存，點「測試」向 Discord 核對。',
    invite: '儲存並測試通過後，開啟下方的邀請連結，把機器人加入伺服器。',
  },
  form: {
    botToken: 'Bot Token',
    botTokenHint: '加密儲存，儲存後不再顯示。',
    staffRoles: '同事的身分組',
    staffRolesHint:
      '填身分組 ID，用逗號分隔。持有這些身分組的人算作自己人；留空時所有人都算客戶。要複製 ID，在 Discord 裡開啟開發者模式，再右鍵點身分組。',
    staffRolesInvalid: '身分組 ID 是 17 到 20 位數字',
    invite: '邀請連結',
    inviteHint:
      '把機器人加入伺服器，所需權限已經帶上。機器人可以加入多個伺服器。',
  },
};

export default zhTW;
