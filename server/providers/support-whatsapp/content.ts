// Which contact a WhatsApp number is: the business's reading of the number the plugin (`@nocobase/app-plugin-whatsapp`)
// hands over.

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
