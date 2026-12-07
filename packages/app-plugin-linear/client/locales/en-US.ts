import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  connection: {
    title: 'Linear',
    description:
      'Linear issues that records can follow: each one’s title, description and state are read from Linear.',
  },
  capabilities: {
    issues: 'Follow issues and open new ones in a team.',
  },
  setup: {
    token:
      'Create a personal API key in Linear under Settings › Account › Security & access:',
    settingsPage: 'Linear security settings',
    webhook:
      'In Linear under Settings › API › Webhooks, add a webhook to this application’s address followed by {{endpoint}}, for Issue events.',
    secret:
      'Copy the signing secret Linear shows for the webhook. The webhook is optional: without it, issues are read again every few minutes.',
    endpointLater: 'the address shown after saving',
    save: 'Enter the key and the signing secret here and save; Test checks the key with Linear.',
  },
  form: {
    webhook:
      'With it, changes to issues arrive within seconds; without it, linked ones are read again every few minutes.',
    token: 'API key',
    tokenHint: 'Kept sealed; it is never shown again.',
    webhookSecret: 'Webhook signing secret',
    webhookSecretHint:
      'The secret Linear made for the webhook and signs each delivery with.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type LinearResource = LocaleResource<typeof enUS>;

export default enUS;
