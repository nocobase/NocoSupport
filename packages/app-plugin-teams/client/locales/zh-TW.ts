import type { TeamsResource } from './en-US.js';

const zhTW: TeamsResource = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'Microsoft Teams 裡的 Azure 機器人：用戶在頻道裡 @機器人，在那則訊息的回覆串裡溝通。',
    account: '機器人',
    tenant: '租用戶 {{id}}',
  },
  capabilities: {
    messaging: '接收頻道裡 @機器人的訊息，並在回覆串裡回覆。',
  },
  setup: {
    create: '在 Azure 入口網站建立一個單一租用戶的 Azure Bot。',
    portal: 'Azure 入口網站',
    ids: '在它的「組態」頁複製 Microsoft App ID 和 App Tenant ID；該租用戶中的非來賓成員算作自己人。',
    secret: '在「管理密碼」裡新增一個用戶端密碼，複製它的值。',
    channel: '在「頻道」頁新增 Microsoft Teams。',
    endpoint: '儲存後，把訊息端點設為本應用的位址加上 {{endpoint}}。',
    endpointLater: '儲存後顯示的位址',
    save: '把它們填到這裡並儲存，點「測試」向 Microsoft 登入核對。只有 2025 年 8 月前建立的多租用戶機器人才勾選多租用戶選項。',
  },
  form: {
    appId: 'Microsoft App ID',
    tenantId: '租用戶 ID',
    guidInvalid: '這裡填 GUID，例如 00000000-0000-0000-0000-000000000000',
    appSecret: '用戶端密碼',
    multiTenant: '這個機器人建立時是多租用戶的',
  },
};

export default zhTW;
