import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  connection: {
    title: 'GitHub',
    description:
      'A GitHub account’s access, through a token: records can follow its issues and pull requests, and the application can read its repositories’ code, releases and files.',
  },
  capabilities: {
    issues:
      'Follow issues and their comments, and open new ones in a repository.',
    pullRequests: 'Follow pull requests and their comments.',
    code: 'Read repositories’ code, files, commits and releases, such as for agents.',
  },
  setup: {
    token:
      'Create a fine-grained personal access token for the repositories it should reach, with {{permissions}}:',
    tokensPage: 'GitHub token settings',
    webhook:
      'In each repository’s Settings › Webhooks, add a webhook to this application’s address followed by {{endpoint}}, content type application/json, with the secret generated below under Webhook secret.',
    events:
      'Choose “Let me select individual events” and tick {{events}}. The webhook is optional: without it, linked ones are read again every few minutes.',
    endpointLater: 'the address shown after saving',
    save: 'Enter the token and the same secret here and save; saving checks the token with GitHub.',
    saveToken:
      'Enter the token here and save; saving checks it with GitHub and what each capability needs.',
    permissions: {
      issues: 'Issues read and write',
      pullRequests: 'Pull requests read-only',
      code: 'Contents read-only',
      metadata: 'Metadata read-only',
    },
    permissionsSeparator: ', ',
  },
  form: {
    webhook:
      'With it, changes to issues and pull requests arrive within seconds; without it, linked ones are read again every few minutes.',
    token: 'Token',
    tokenHint: 'Kept sealed; it is never shown again.',
    webhookSecret: 'Webhook secret',
    webhookSecretHint:
      'The secret GitHub signs each delivery with, the same in both places: Generate one here and copy it to GitHub.',
    repositories: 'Repositories',
    repositoriesNone:
      'The token reaches no repository yet. Choose repositories in the token’s settings, then save or test the connection.',
    repositoriesHint:
      'The repositories the token reaches, at most 100, updated when the connection is saved or tested.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type GithubResource = LocaleResource<typeof enUS>;

export default enUS;
