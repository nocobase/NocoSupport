import type { FeishuResource } from './en-US.js';

const zhTW: FeishuResource = {
  connection: {
    title: '飛書 / Lark',
    account: '機器人',
    description:
      '飛書或 Lark 應用的機器人：用戶在群組裡 @機器人，或在話題群組裡發起話題，在訊息的話題裡溝通。',
    groups_one: '{{count}} 個群組',
    groups_other: '{{count}} 個群組',
  },
  capabilities: {
    messaging: '接收群組裡 @機器人的訊息，並在話題裡回覆。',
    notifications: '在機器人所在的群組裡發送通知卡片。',
  },
  setup: {
    create: '在開發者後台建立企業自建應用，並新增機器人能力：',
    console: '開發者後台',
    permissions:
      '在「權限管理」裡開通 im:message.group_at_msg:readonly、im:message:send_as_bot、im:chat:readonly、im:message.group_msg、im:resource 和 im:message:readonly。',
    credentials: '在「憑證與基礎資訊」裡複製 App ID 和 App Secret。',
    events:
      '在「事件與回呼」裡選擇使用長連線接收事件，新增 im.message.receive_v1、im.chat.member.bot.added_v1、im.chat.member.bot.deleted_v1、im.chat.disbanded_v1 和 im.chat.updated_v1，然後發佈版本。',
    save: '把 App ID 和 App Secret 填到這裡並儲存，儲存時會自動向飛書核對。',
  },
  form: {
    domain: '版本',
    domains: {
      feishu: '飛書',
      lark: 'Lark（國際版）',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: '加密儲存，儲存後不再顯示。',
    longConnectionHint: '事件透過本伺服器建立的長連線接收，不需要公開位址。',
    groups: '所在群組',
    groupsNone:
      '還沒有加入任何群組。在群組設定的「群機器人」裡新增機器人，儲存或測試連線後更新。',
    groupsHint:
      '儲存或測試連線時更新。在飛書群組設定的「群機器人」裡把機器人加入群組。',
  },
};

export default zhTW;
