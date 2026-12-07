import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  connection: {
    title: 'WeCom',
    description:
      'WeChat Customer Service through a WeCom self-built app: customers write to your accounts in WeChat.',
    account: 'Organization',
    accounts_one: '{{count}} customer service account',
    accounts_other: '{{count}} customer service accounts',
  },
  capabilities: {
    messaging:
      'Receive what customers write to your accounts in WeChat, and reply.',
  },
  setup: {
    api: 'In WeCom’s admin console, open App Management → WeChat Customer Service, choose API, select a self-built app to call it and bind the accounts to connect.',
    console: 'WeCom admin console',
    corpId: 'Copy the Corp ID at the bottom of My Company → Company Info.',
    secret:
      'Open the app under App Management → Self-built and copy its Secret. Its visibility must include the colleagues who receive customers.',
    callback:
      'Under the app’s Receive messages → API receiving settings, generate a Token and an EncodingAESKey, enter them here, and set the URL below.',
    ip: 'List this server’s public IP among the app’s trusted IPs, or calls fail with 60020.',
  },
  form: {
    corpId: 'Corp ID',
    appSecret: 'App secret',
    secretHint: 'Kept sealed; it is never shown again.',
    callbackToken: 'Callback token',
    encodingAesKey: 'EncodingAESKey',
    callbackHint: 'As set in the app’s API receiving settings; kept sealed.',
    callbackUrl: 'Callback URL',
    callbackUrlHint:
      'Once saved, WeCom posts to /api/connections/{connection ID}/webhook. WeCom also checks the address with a GET request, which this page’s address does not answer: an application that connects WeCom gives WeCom an address of its own that answers it.',
  },
};

export type WechatResource = LocaleResource<typeof enUS>;

export default enUS;
