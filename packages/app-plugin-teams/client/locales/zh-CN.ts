import type { TeamsResource } from './en-US.js';

const zhCN: TeamsResource = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'Microsoft Teams 里的 Azure 机器人：用户在频道里 @机器人，在那条消息的回复串里沟通。',
    account: '机器人',
    tenant: '租户 {{id}}',
  },
  capabilities: {
    messaging: '接收频道里 @机器人的消息，并在回复串里回复。',
  },
  setup: {
    create: '在 Azure 门户创建一个单租户的 Azure Bot：',
    portal: 'Azure 门户',
    ids: '在它的“配置”页复制 Microsoft App ID 和 App Tenant ID。',
    secret: '在“管理密码”里新建一个客户端密码，复制它的值。',
    channel: '在“频道”页添加 Microsoft Teams。',
    endpoint: '保存后，把消息终结点设为本应用的地址加上 {{endpoint}}。',
    endpointLater: '保存后显示的地址',
    save: '把它们填到这里并保存，点“测试”向 Microsoft 登录核对。',
  },
  form: {
    appId: 'Microsoft App ID',
    appIdHint: 'Azure Bot 的应用注册。',
    tenantId: '租户 ID',
    tenantIdHint:
      '你的 Microsoft Entra 租户：机器人在这里登录，其中非来宾成员算作自己人。',
    guidInvalid: '这里填 GUID，例如 00000000-0000-0000-0000-000000000000',
    appSecret: '客户端密码',
    appSecretHint: '加密保存，保存后不再显示。',
    multiTenant: '这个机器人创建时是多租户的',
    multiTenantHint:
      'Azure 已不再为新机器人提供多租户。只有 2025 年 8 月前创建的机器人才需要打开。',
  },
};

export default zhCN;
