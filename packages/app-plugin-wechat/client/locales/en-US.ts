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
      'Under the app’s Receive messages → API receiving settings, generate a Token and an EncodingAESKey and enter them here.',
    url: 'For the URL, give WeCom the address your application serves for it: WeCom checks the URL with a GET request, which the webhook address below does not answer.',
    ip: 'List this server’s public IP among the app’s trusted IPs, or calls fail with 60020.',
  },
  form: {
    corpId: 'Corp ID',
    appSecret: 'App secret',
    callbackToken: 'Callback token',
    encodingAesKey: 'EncodingAESKey',
  },
};

export type WechatResource = LocaleResource<typeof enUS>;

export default enUS;
