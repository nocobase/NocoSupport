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
    api: 'In the WeCom admin console, open App Management → WeChat Customer Service → API, choose the self-built app that may call it, then hand it the customer service accounts to connect.',
    console: 'WeCom admin console',
    corpId: 'Copy the Corp ID at the bottom of My Company → Company Info.',
    secret:
      'Open the app under App Management → Self-built and copy its Secret. Its visibility must include the colleagues who receive customers.',
    callback:
      'Optional: under the app’s Receive messages → API receiving settings, generate a Token and an EncodingAESKey and enter them here.',
    url: 'For the URL, give WeCom the address your application serves for it: WeCom checks the URL with a GET request, which the webhook address below does not answer.',
    ip: 'List this server’s public IP among the app’s trusted IPs, or calls fail with 60020.',
  },
  form: {
    webhook:
      'With it, customers’ new messages arrive within seconds; without it, they are fetched every 10 minutes.',
    corpId: 'Corp ID',
    appSecret: 'App secret',
    callbackToken: 'Callback token',
    encodingAesKey: 'EncodingAESKey',
  },
};

export type WechatResource = LocaleResource<typeof enUS>;

export default enUS;
