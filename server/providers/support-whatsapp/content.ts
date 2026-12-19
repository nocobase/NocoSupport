// Which contact a WhatsApp number is: the business's reading of the number the plugin (`@nocobase/app-plugin-whatsapp`)
// hands over.

import type { DatabaseConnection } from '@nocobase/db';
import { phoneDigits } from '@nocobase/app-plugin-whatsapp/server';

/**
 * Whether a contact's phone is this WhatsApp number. WhatsApp always gives the country code; a phone kept without one still
 * matches its ending, when it is long enough not to be chance.
 */
export function samePhone(contactPhone: unknown, waId: string): boolean {
  const digits = phoneDigits(contactPhone);
  if (!digits) return false;
  return digits === waId || (digits.length >= 8 && waId.endsWith(digits));
}

/** Probe every possible local number directly. Two matches already rule out automatic binding. */
export async function matchingContact(
  connection: DatabaseConnection,
  waId: string,
) {
  if (!/^\d{8,64}$/.test(waId)) return null;
  const numbers = Array.from({ length: waId.length - 7 }, (_, start) =>
    waId.slice(start),
  );
  const rows = await connection.query
    .selectFrom('contacts')
    .select(['id', 'companyId', 'phone'])
    .where('employed', '=', true)
    .where('phoneDigits', 'in', numbers)
    .orderBy('id', 'asc')
    .limit(2)
    .execute();
  return rows.length === 1 && samePhone(rows[0].phone, waId) ? rows[0] : null;
}
