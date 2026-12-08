import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  connection: {
    title: 'WhatsApp',
    description:
      'A WhatsApp Business number on Meta’s Cloud API: people message it and get replies on the same number.',
    account: 'Number',
  },
  capabilities: {
    messaging: 'Receive messages sent to the number, and reply from it.',
  },
  setup: {
    create:
      'Create a Business app in Meta’s developer dashboard and add WhatsApp to it.',
    portal: 'Meta’s developer dashboard',
    number:
      'Under WhatsApp › API Setup, copy the phone number ID (not the phone number itself) and the WhatsApp Business Account ID; without the account ID, no message templates are copied.',
    token:
      'Create a system user with a permanent access token that may manage and message the account.',
    secret:
      'Under App settings › Basic, copy the app secret: it proves each webhook delivery is Meta’s.',
    webhook:
      'Make up a verify token, then subscribe the webhook to messages at the callback address your application gives, with that token.',
  },
  form: {
    phoneNumberId: 'Phone number ID',
    wabaId: 'WhatsApp Business Account ID',
    accessToken: 'Access token',
    appSecret: 'App secret',
    verifyToken: 'Verify token',
    number: 'Number',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type WhatsappResource = LocaleResource<typeof enUS>;

export default enUS;
