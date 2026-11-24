import { useTranslation } from '@nocobase/i18n/client';

/**
 * What stands between two pieces of translated text set one after another on a line: a sentence and the link, button
 * or second sentence that follows it. English writes a space there. Chinese and Japanese write nothing, their full
 * stop and question mark already ending in room of their own, so a space written into the markup showed as a gap
 * after every such sentence.
 *
 * Use it in place of `{' '}` wherever the text before it is a translated sentence or phrase. A space that separates
 * a value from its label or a number from a title (`#12 Title`) is not this and stays a plain space.
 */
export function SentenceGap(): string {
  const { i18n } = useTranslation();
  return /^(zh|ja)\b/i.test(i18n.language) ? '' : ' ';
}
