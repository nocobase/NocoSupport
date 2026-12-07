import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  connection: {
    title: 'GitHub',
    description:
      'A GitHub account, connected through a token, and the repositories it can reach.',
    repositories_one: '{{count}} repository',
    repositories_other: '{{count}} repositories',
  },
  capabilities: {
    issues:
      'Follow issues and their comments, and open new ones in a repository.',
    pullRequests: 'Follow pull requests and their comments.',
    code: 'Read repositories’ code, files, commits and releases, such as for agents.',
  },
  setup: {
    token:
      'In {{page}}, create a fine-grained personal access token for the repositories it should reach, with {{permissions}}, and enter it below under Token.',
    tokensPage: 'GitHub token settings',
    webhook:
      'Optional: in each repository’s Settings › Webhooks, add a webhook to this application’s address followed by {{endpoint}}, content type application/json, with the secret generated below under Webhook secret; choose “Let me select individual events” and tick {{events}}.',
    endpointLater: 'the address shown after saving',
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
      'With it, changes and comments on issues and pull requests arrive within seconds; without it, linked ones are read again every few minutes.',
    token: 'Token',
    webhookSecret: 'Webhook secret',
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
