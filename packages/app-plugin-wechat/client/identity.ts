import type { ConnectionFormDefinition } from '@nocobase/app-plugin-connections/client';

type DescribeIdentity = NonNullable<ConnectionFormDefinition['describeIdentity']>;

/**
 * The identity line on a WeCom connection's card: the organization's Corp ID and how many customer service accounts
 * the last test found, such as `ww1234567890abcdef · 2 customer service accounts`. The count is left out when WeCom
 * would not list them; null before a test has signed in.
 */
export const describeWechatIdentity: DescribeIdentity = ({ identity }, t) => {
  const corpId = text(identity?.corpId);
  if (!corpId) return null;
  const accounts = identity?.accounts;
  return typeof accounts === 'number'
    ? `${corpId} · ${t('connection.accounts', { count: accounts })}`
    : corpId;
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
