import type { ConnectionFormDefinition } from '@nocobase/app-plugin-connections/client';

type DescribeIdentity = NonNullable<ConnectionFormDefinition['describeIdentity']>;

/**
 * The identity line on a Jira connection's card: the account the last test found and the site it is on, by its host,
 * such as `agent@acme.com · acme.atlassian.net`; null before a test has read the account.
 */
export const describeJiraIdentity: DescribeIdentity = ({ identity, settings }) => {
  const login = text(identity?.login);
  if (!login) return null;
  const site = hostOf(settings.site);
  return site ? `${login} · ${site}` : login;
};

/** An address's host, with its port when it has one; null for what is not an address. */
function hostOf(value: unknown): string | null {
  const address = text(value);
  if (!address) return null;
  try {
    return (
      new URL(address.includes('://') ? address : `https://${address}`).host ||
      null
    );
  } catch {
    return null;
  }
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
