import type { ConnectionFormDefinition } from '@nocobase/app-plugin-connections/client';

type DescribeIdentity = NonNullable<ConnectionFormDefinition['describeIdentity']>;

/**
 * The identity line on a Teams connection's card. Teams has no bot name to read, so it is the bot's app id and its
 * tenant, each cut to its first eight characters so two GUIDs do not fill the card: `1b2c3d4e… · tenant 9f8e7d6c…`.
 * Null before a test has signed the bot in.
 */
export const describeTeamsIdentity: DescribeIdentity = ({ identity }, t) => {
  const appId = text(identity?.appId);
  if (!appId) return null;
  const tenantId = text(identity?.tenantId);
  return tenantId
    ? `${short(appId)} · ${t('connection.tenant', { id: short(tenantId) })}`
    : short(appId);
};

function short(id: string): string {
  return id.length > 8 ? `${id.slice(0, 8)}…` : id;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
