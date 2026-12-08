import type { ConnectionFormDefinition } from '@nocobase/app-plugin-connections/client';

type DescribeIdentity = NonNullable<
  ConnectionFormDefinition['describeIdentity']
>;

/**
 * The identity line on a Discord connection's card: the bot's name and how many servers the last test found it in,
 * such as `NocoSupport · 3 servers`. The count is left out when Discord would not list them; null before a test has
 * read the bot.
 */
export const describeDiscordIdentity: DescribeIdentity = ({ identity }, t) => {
  const name = text(identity?.name);
  if (!name) return null;
  const servers = identity?.servers;
  return Array.isArray(servers)
    ? `${name} · ${t('connection.servers', { count: servers.length })}`
    : name;
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
