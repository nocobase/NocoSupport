import type { ConnectionFormDefinition } from '@nocobase/app-plugin-connections/client';

type DescribeIdentity = NonNullable<ConnectionFormDefinition['describeIdentity']>;

/**
 * The identity line on a WhatsApp connection's card: the number's verified display name and the number, such as
 * `NocoSupport · +1 555-0100`; null before a test has read the number.
 */
export const describeWhatsappIdentity: DescribeIdentity = ({ identity }) => {
  const name = text(identity?.name);
  if (!name) return null;
  const phone = text(identity?.displayPhone);
  return phone ? `${name} · ${phone}` : name;
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
