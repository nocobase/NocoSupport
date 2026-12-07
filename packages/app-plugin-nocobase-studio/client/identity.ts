import type { ConnectionFormDefinition } from '@nocobase/app-plugin-connections/client';

type DescribeIdentity = NonNullable<ConnectionFormDefinition['describeIdentity']>;

/**
 * The identity line on a Studio connection's card: whom the key belongs to and the server, by its host and any port
 * without the application path, such as `agent@acme.com · studio.acme.com`; null before a test has read the key.
 */
export const describeStudioIdentity: DescribeIdentity = ({
  identity,
  settings,
}) => {
  const login = text(identity?.login);
  if (!login) return null;
  const server = hostOf(settings.server);
  return server ? `${login} · ${server}` : login;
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
