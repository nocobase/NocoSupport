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

/**
 * The identity line on a Discord webhook connection's card: the webhook's name and the channel it posts in, such as
 * `Captain Hook · #general`, when a bot connection in the same server could tell the channel's name; null before a
 * test has read the webhook.
 */
export const describeDiscordWebhookIdentity: DescribeIdentity = ({
  identity,
}) => {
  const name = text(identity?.name);
  if (!name) return null;
  const channel = text(identity?.channelName);
  return channel ? `${name} · #${channel}` : name;
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
