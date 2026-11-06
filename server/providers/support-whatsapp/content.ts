// A support reply as WhatsApp shows it: it has its own light markup and no links with labels, and it takes 4,096 characters.

const LIMIT = 4096;

export function whatsappText(markdown: string): string {
  const text = markdown
    .replace(/^#{1,6}\s+(.+)$/gmu, '*$1*')
    .replace(/\*\*(.+?)\*\*/gu, '*$1*')
    .replace(/__(.+?)__/gu, '*$1*')
    .replace(/~~(.+?)~~/gu, '~$1~')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/gu, '$1 ($2)')
    .trim();
  return text.length > LIMIT ? `${text.slice(0, LIMIT - 1)}…` : text;
}

/** The digits of a phone number, which is how WhatsApp names a person. */
export function phoneDigits(phone: unknown): string {
  return typeof phone === 'string' ? phone.replace(/\D/gu, '') : '';
}

/**
 * Whether a contact's phone is this WhatsApp number. WhatsApp always gives the country code; a phone kept without one still
 * matches its ending, when it is long enough not to be chance.
 */
export function samePhone(contactPhone: unknown, waId: string): boolean {
  const digits = phoneDigits(contactPhone);
  if (!digits) return false;
  return digits === waId || (digits.length >= 8 && waId.endsWith(digits));
}
