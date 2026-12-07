import type { ConnectionFormDefinition } from '@nocobase/app-plugin-connections/client';

type DescribeIdentity = NonNullable<ConnectionFormDefinition['describeIdentity']>;

/**
 * The identity line on a GitHub connection's card: the token's login and how many repositories the last test found
 * it reaching, such as `octocat · 12 repositories`. The count is left out when GitHub would not list them; null
 * before a test has read the account.
 */
export const describeGithubIdentity: DescribeIdentity = ({ identity }, t) => {
  const login = text(identity?.login);
  if (!login) return null;
  const repositories = identity?.repositories;
  return Array.isArray(repositories)
    ? `${login} · ${t('connection.repositories', { count: repositories.length })}`
    : login;
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
