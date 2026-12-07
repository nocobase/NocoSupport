import type { ConnectionFormDefinition } from '@nocobase/app-plugin-connections/client';

type DescribeIdentity = NonNullable<ConnectionFormDefinition['describeIdentity']>;

/**
 * The identity line on a Linear connection's card: whom the key belongs to and the workspace it is in, such as
 * `agent@acme.com · Acme`. The workspace is left out for a connection last tested before it was kept; null before a
 * test has read the key.
 */
export const describeLinearIdentity: DescribeIdentity = ({ identity }) => {
  const login = text(identity?.login);
  if (!login) return null;
  const workspace = text(identity?.workspace);
  return workspace ? `${login} · ${workspace}` : login;
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
