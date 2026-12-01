import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  connection: {
    title: 'GitHub',
    description:
      'GitHub issues and pull requests that records can follow: each one’s title, description and state are read from GitHub.',
  },
  setup: {
    token:
      'Create a fine-grained personal access token with Issues read and write (and Contents read for reading code) on the repositories it should reach:',
    tokensPage: 'GitHub token settings',
    webhook:
      'In each repository’s Settings › Webhooks, add a webhook to this application’s address followed by {{endpoint}}, content type application/json, with a secret of your own.',
    events:
      'Choose “Let me select individual events” and tick Issues and Pull requests. The webhook is optional: without it, issues are read again every few minutes.',
    endpointLater: 'the address shown after saving',
    save: 'Enter the token and the same secret here and save; Test checks the token with GitHub.',
  },
  form: {
    token: 'Token',
    tokenHint: 'Kept sealed; it is never shown again.',
    webhookSecret: 'Webhook secret',
    webhookSecretHint:
      'The secret GitHub signs each delivery with; any long random text, entered in both places.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type GithubResource = LocaleResource<typeof enUS>;

export default enUS;
