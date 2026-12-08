import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  connection: {
    title: 'Jira',
    description:
      'Jira Cloud work items that records can follow: each one’s summary, description and status are read from Jira.',
  },
  purposes: {
    issues: 'Work items',
  },
  capabilities: {
    issues: 'Follow work items and open new ones in a project.',
  },
  setup: {
    token:
      'Sign in to Atlassian as the account the connection acts for and create an API token:',
    tokensPage: 'Atlassian API tokens',
    webhook:
      'In Jira, under Settings › System › WebHooks, create a webhook to this application’s address followed by {{endpoint}}, with the secret generated below under Webhook secret.',
    events:
      'Tick the Issue events created, updated and deleted. The webhook is optional: without it, work items are read again every few minutes.',
    endpointLater: 'the address shown after saving',
    save: 'Enter your Jira Cloud site (such as acme.atlassian.net), the account’s email, the token and the same secret here and save; Test signs in to Jira.',
  },
  form: {
    webhook:
      'With it, changes to work items arrive within seconds; without it, linked ones are read again every few minutes.',
    site: 'Site',
    email: 'Account email',
    token: 'API token',
    webhookSecret: 'Webhook secret',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type JiraResource = LocaleResource<typeof enUS>;

export default enUS;
