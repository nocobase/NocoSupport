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

/**
 * A subject without what replying and forwarding put before it, nor the `[#number]` of a ticket: what a ticket made
 * from the mail is called. The same as the server's `mailTitle` (`server/providers/support-mail/contracts.ts`).
 */
export function mailTitle(subject: string): string {
  return subject
    .replace(/[\r\n]/g, ' ')
    .replace(
      /^\s*(?:(?:re|fw|fwd|aw|wg|回复|答复|转发)\s*[:：]\s*|\[#\d+\]\s*)+/gi,
      '',
    )
    .trim();
}
