// Languages a customer writes in and the team works in, as BCP 47 tags. Two tags name the same language when their
// primary subtags agree: a customer writing `en-GB` needs no translation for a team working in `en`. Chinese is the
// exception: Traditional and Simplified are written differently, so they are told apart by script.

const TAG = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u;

/** A tag as stored: its primary subtag lower case, the rest as given; null for anything that is not one. */
export function languageTag(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const [primary = '', ...rest] = value.trim().replace(/_/gu, '-').split('-');
  const tag = [primary.toLowerCase(), ...rest].join('-');
  return TAG.test(tag) && tag.length <= 16 ? tag : null;
}

/** Chinese by its script: Traditional for `zh-TW`, `zh-HK`, `zh-MO` and `zh-Hant`, else Simplified. */
const TRADITIONAL = ['hant', 'tw', 'hk', 'mo'];

/** What a tag is read as: its primary subtag, and for Chinese its script as well. */
function writtenAs(tag: string): string {
  const parts = tag.toLowerCase().split('-');
  if (parts[0] !== 'zh') return parts[0] ?? '';
  return parts.some((part) => TRADITIONAL.includes(part))
    ? 'zh-hant'
    : 'zh-hans';
}

export const sameLanguage = (a: string, b: string): boolean =>
  writtenAs(a) === writtenAs(b);

/**
 * The language's English name, for a prompt: a model reads "Chinese" more surely than `zh-CN`, and Chinese by its script,
 * "Traditional Chinese" rather than "Chinese (Taiwan)".
 */
export function languageName(tag: string): string {
  const written = writtenAs(tag);
  const named = written.startsWith('zh-') ? written : tag;
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(named) ?? tag;
  } catch {
    return tag;
  }
}

/** What one message of the customer's said of their language, oldest first. */
export interface LanguageSign {
  /** The language the customer wrote their own words in; null when it held none (a log alone, "OK", an emoji). */
  readonly language: string | null;
  /** A language the customer asked to be answered in, such as "please reply in English". */
  readonly requested: string | null;
}

/** Of the latest messages with words of the customer's own, how many are looked at for switching back and forth. */
const RECENT = 4;

/**
 * The language to answer a customer in, from what their messages said, oldest first:
 * - a language they asked for holds until they ask for another;
 * - otherwise the language of their latest message with words of their own, so "OK" or a pasted log changes nothing,
 *   once it is settled: when it and the one before agree, that is the language now, whatever came earlier;
 * - but when the latest just switched, and their messages have been switching back and forth, the language they first
 *   wrote in, rather than following each message.
 * Null while no message has said.
 */
export function customerLanguageOf(signs: readonly LanguageSign[]): {
  readonly language: string;
  readonly source: 'requested' | 'detected';
} | null {
  const requested = [...signs]
    .reverse()
    .find((sign) => sign.requested)?.requested;
  if (requested) return { language: requested, source: 'requested' };
  const spoken = signs
    .map((sign) => sign.language)
    .filter((language): language is string => Boolean(language));
  if (!spoken.length) return null;
  const last = spoken[spoken.length - 1];
  // Two in a row in one language: they have settled on it.
  if (spoken.length >= 2 && sameLanguage(spoken[spoken.length - 2], last))
    return { language: last, source: 'detected' };
  const recent = spoken.slice(-RECENT);
  let switches = 0;
  for (let index = 1; index < recent.length; index += 1)
    if (!sameLanguage(recent[index], recent[index - 1])) switches += 1;
  return {
    language: switches >= 2 ? spoken[0] : last,
    source: 'detected',
  };
}
