/**
 * Names are limited by their character count, the same in every language, as most multilingual products count: a
 * Chinese character and a letter each count one, so a count is always a whole number. A character is what one sees, so
 * a letter with combining marks or an emoji counts once. Each limit is sized for English, so Chinese may run twice as
 * wide on screen, and the narrow places cut a name off. The limits were halved Chinese counts before (a letter counted
 * a half), so every name held then still fits. The server counts the same (`nameWidth` in server/support/values.ts).
 */
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** A name's length in characters as one sees them. (Named for when names were held to a width on screen.) */
export function nameWidth(name: string): number {
  let count = 0;
  for (const _ of graphemes.segment(name)) count += 1;
  return count;
}

/** A new ticket's subject, from the portal, the web form or a colleague (`TICKET_TITLE_WIDTH` on the server). */
export const TICKET_TITLE_MAX = 160;
/** What is asked in a new ticket, held as a name is (`REQUEST_TEXT_WIDTH` on the server); Markdown counts with it. */
export const REQUEST_TEXT_MAX = 6000;

/** A tag reads at a glance on a ticket row. */
export const TAG_NAME_MAX = 20;
/** A company's full name and a contact's name head their pages. */
export const RECORD_NAME_MAX = 100;
/** A company's short name stands in for it in lists, as short as a tag. */
export const SHORT_NAME_MAX = 20;
/** A company's introduction. */
export const COMPANY_INTRO_MAX = 2000;
/** A sub-status shows beside its status on a ticket row, as short as a tag. */
export const SUBSTATUS_NAME_MAX = 20;
/** A service's name, in pickers and card titles. */
export const SERVICE_NAME_MAX = 40;
/** An assignment rule's name, in the rules list. */
export const RULE_NAME_MAX = 60;

/**
 * An input's own cap for a name of `max` characters, in code units: loose enough for letters with combining marks and
 * emoji, within the name's column (64 characters unless given).
 */
export const nameMaxLength = (max: number, column = 64): number =>
  Math.min(max * 4, column);

/** What the messages about a name's limit read: `count` characters written of `max`. */
export function nameLimit(
  max: number,
  name = '',
): { count: number; max: number } {
  return { count: nameWidth(name), max };
}
