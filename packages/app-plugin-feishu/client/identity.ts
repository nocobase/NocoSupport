import type { ConnectionFormDefinition } from '@nocobase/app-plugin-connections/client';

type DescribeIdentity = NonNullable<
  ConnectionFormDefinition['describeIdentity']
>;

/**
 * The identity line on a Feishu connection's card: the bot's name and how many groups the last test found it in,
 * such as `NocoSupport · 4 groups`. The count is left out when Feishu would not list them; null before a test has
 * read the bot.
 */
export const describeFeishuIdentity: DescribeIdentity = ({ identity }, t) => {
  const name = text(identity?.name);
  if (!name) return null;
  const groups = identity?.groups;
  return Array.isArray(groups)
    ? `${name} · ${t('connection.groups', { count: groups.length })}`
    : name;
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
