/**
 * A mail's text as tickets keep it, which their timeline renders as Markdown: no blank lines around it, at most one
 * between paragraphs, and each line break kept as one (two trailing spaces), since mail is written line by line and
 * Markdown would join the lines. The same as the server's `mailText` (`server/providers/support-mail/contracts.ts`),
 * which converts mail into tickets, so a pending mail reads as its ticket will.
 */
export function mailText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u00a0]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .replace(/([^\n])\n(?=[^\n])/g, '$1  \n');
}
