import type { StudioResource } from './en-US.js';

const zhCN: StudioResource = {
  connection: {
    title: 'NocoBase Studio',
    description:
      '记录可以跟随的 NocoBase Studio Issue：标题、描述和状态每隔几分钟从 Studio 读取一次，因为 Studio 不发送 Webhook。',
  },
  capabilities: {
    issues: '跟踪 Issue 的变化，并在项目里新建 Issue。',
  },
  setup: {
    key: '在 Studio 的“设置 › API 密钥”中创建一个 API 密钥。个人密钥以该人的身份创建 Issue；组织密钥需要在下方填写默认负责人。',
    server:
      '填写 Studio 服务器地址，包含应用路径，例如 studio.example.com/main。',
    owner:
      '可选：当 Issue 对应的人在 Studio 没有相同邮箱的账号时，由哪位 Studio 用户负责新 Issue。',
    save: '保存；“测试”会向服务器确认密钥属于谁。',
  },
  form: {
    server: '服务器地址',
    serverHint: '源地址加应用路径，Studio 的页面和 API 都在其下。',
    serverInvalid: '请填写服务器地址，例如 studio.example.com/main。',
    token: 'API 密钥',
    tokenHint: '加密保存，不会再次显示。',
    defaultOwner: '默认负责人',
    defaultOwnerHint:
      'Studio 用户 ID。留空时，新 Issue 由邮箱匹配的人负责，否则由密钥所属的人负责。',
  },
};

export default zhCN;
