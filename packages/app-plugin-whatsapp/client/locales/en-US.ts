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
      'Create a Business app in Meta’s developer dashboard and add WhatsApp to it:',
    portal: 'Meta developer dashboard',
    number:
      'Under WhatsApp › API Setup, copy the phone number ID and the WhatsApp Business Account ID.',
    token:
      'Create a system user with a permanent access token that may manage and message the account.',
    secret:
      'Under App settings › Basic, copy the app secret: it proves each webhook delivery is Meta’s.',
    webhook:
      'Make up a verify token, then subscribe the webhook to messages at the callback address your application gives, with that token.',
  },
  form: {
    phoneNumberId: 'Phone number ID',
    phoneNumberIdHint: 'The number’s ID in Meta, not the phone number itself.',
    wabaId: 'WhatsApp Business Account ID',
    wabaIdHint:
      'The account the message templates are read from; without it no templates are copied.',
    accessToken: 'Access token',
    accessTokenHint:
      'A system user’s permanent token. Kept sealed; it is never shown again.',
    appSecret: 'App secret',
    appSecretHint:
      'Checks the signature of every webhook delivery. Kept sealed; it is never shown again.',
    verifyToken: 'Verify token',
    verifyTokenHint:
      'What Meta must present when it checks the webhook address. Kept sealed.',
    number: 'Number',
    numberHint: 'As Meta named it at the last test.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type WhatsappResource = LocaleResource<typeof enUS>;

export default enUS;
