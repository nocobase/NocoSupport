/**
 * Names are limited by their width on screen rather than their character count, so a limit reads the same in every
 * language: a character that shows full width (Chinese, Japanese, Korean, full-width signs, emoji) counts one, any other
 * (Latin, Cyrillic, Arabic, Thai and other scripts, digits, half-width signs) a half. A character is what one sees, so a
 * letter with combining marks counts once. The server holds names to the same (`nameWidth` in server/support/values.ts).
 */
const WIDE =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Extended_Pictographic}\u3000-\u303f\uff01-\uff60\uffe0-\uffe6]/u;
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** A name's width in characters: one for each full-width character, a half for any other. */
export function nameWidth(name: string): number {
  let width = 0;
  for (const { segment } of graphemes.segment(name))
    width += WIDE.test(segment) ? 1 : 0.5;
  return width;
}

/** A new ticket's subject, from the portal, the web form or a colleague (`TICKET_TITLE_WIDTH` on the server). */
export const TICKET_TITLE_MAX = 80;
/** What is asked in a new ticket, held as a name is (`REQUEST_TEXT_WIDTH` on the server); Markdown counts with it. */
export const REQUEST_TEXT_MAX = 3000;

/** A tag reads at a glance on a ticket row: ten Chinese characters or twenty letters. */
export const TAG_NAME_MAX = 10;
/** A company's full name and a contact's name head their pages. */
export const RECORD_NAME_MAX = 50;
/** A company's short name stands in for it in lists, as short as a tag. */
export const SHORT_NAME_MAX = 10;
/** A company's introduction: a thousand Chinese characters, two thousand letters. */
export const COMPANY_INTRO_MAX = 1000;
/** A sub-status shows beside its status on a ticket row, as short as a tag. */
export const SUBSTATUS_NAME_MAX = 10;
/** A service's name, in pickers and card titles. */
export const SERVICE_NAME_MAX = 20;
/** An assignment rule's name, in the rules list. */
export const RULE_NAME_MAX = 30;

/**
 * An input's own cap for a name of `max` width: loose enough for letters with combining marks, within the name's
 * column (64 characters unless given).
 */
export const nameMaxLength = (max: number, column = 64): number =>
  Math.min(max * 4, column);

/**
 * What the messages about a name's limit read: `count` and `max` in Chinese characters, `letters` and `lettersMax` in
 * letters (twice as many). Each language says it in the unit its readers count in, so "good" is 2 of 10 in Chinese and
 * 4 of 20 in English.
 */
export function nameLimit(
  max: number,
  name = '',
): { count: number; max: number; letters: number; lettersMax: number } {
  const width = nameWidth(name);
  return {
    count: Math.ceil(width),
    max,
    letters: width * 2,
    lettersMax: max * 2,
  };
}
