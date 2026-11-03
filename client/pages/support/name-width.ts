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

/** A tag reads at a glance on a ticket row: ten Chinese characters or twenty letters. */
export const TAG_NAME_MAX = 10;
/** A company's full name and a contact's name head their pages. */
export const RECORD_NAME_MAX = 50;
/** A company's short name stands in for it in lists, as short as a tag. */
export const SHORT_NAME_MAX = 10;

/** An input's own cap for a name of `max` width: loose enough for letters with combining marks. */
export const nameMaxLength = (max: number): number => max * 4;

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
