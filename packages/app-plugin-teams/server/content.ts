// Turns the text of a Teams activity into the words a timeline keeps. What it cannot carry, files above all, is said to
// exist rather than dropped.

/** Teams refuses a message over 100 KB, and asks that the message itself stay within this. */
const MESSAGE_BYTES = 80 * 1024;
const MARKUP =
  /<\/?(?:p|div|span|b|i|u|s|em|strong|a|ul|ol|li|img|attachment|table|thead|tbody|tr|td|th|h[1-6]|pre|code|blockquote|systemeventmessage)\b[^>]*>/gi;

/** Takes out the mentions of the bot, as their own entities spell them. */
export function withoutMentions(
  text: string,
  mentions: readonly string[],
): string {
  return mentions.reduce((rest, mention) => rest.replaceAll(mention, ''), text);
}

export function teamsWords(input: {
  readonly text: string;
  readonly fileCount: number;
  /** What stands for files the words cannot carry, in the reader's locale. */
  readonly attachmentNote: string;
}): string {
  const words = input.text
    .replace(/<at[^>]*>(.*?)<\/at>/gi, '@$1')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(MARKUP, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
  const note = input.fileCount ? input.attachmentNote : '';
  return [words, note].filter(Boolean).join('\n');
}

/** Cuts a reply to what Teams takes, on a character and with a mark that it was cut. */
export function fitMessage(
  text: string,
  limit: number = MESSAGE_BYTES,
): string {
  const bytes = Buffer.from(text, 'utf8');
  if (bytes.length <= limit) return text;
  // A cut through a character decodes to a replacement mark, which is dropped.
  const cut = bytes
    .subarray(0, limit - 3)
    .toString('utf8')
    .replace(/�$/, '');
  return `${cut}…`;
}
