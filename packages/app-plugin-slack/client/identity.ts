import type { ConnectionFormDefinition } from '@nocobase/app-plugin-connections/client';

type DescribeIdentity = NonNullable<ConnectionFormDefinition['describeIdentity']>;

/**
 * The identity line on a Slack connection's card: the bot's name and its workspace, such as `NocoSupport · Acme`;
 * null before a test has read the bot.
 */
export const describeSlackIdentity: DescribeIdentity = ({ identity }) => {
  const name = text(identity?.name);
  if (!name) return null;
  const team = text(identity?.teamName);
  return team ? `${name} · ${team}` : name;
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
