import { createHash } from 'node:crypto';
import type { MailMessage } from '@nocobase/app-plugin-mail';
import { compile } from 'html-to-text';

/** A snapshot obtained through beta.21's public message detail API. */
export interface IncomingMail {
  message: MailMessage;
  /** Deferred/failed bodies remain retryable until a later scan reads complete content. */
  ready: boolean;
}

/** Best-effort filtering: beta.21 does not expose Auto-Submitted, Precedence or raw MIME headers. */
export function automaticMail(
  message: Pick<MailMessage, 'from' | 'subject' | 'draft'>,
): boolean {
  const sender = (message.from?.address ?? '').split('@')[0] ?? '';
  return (
    /^(?:自动回复|自動回覆|退信|邮件投递失败|郵件投遞失敗)/.test(
      message.subject.trim(),
    ) ||
    message.draft ||
    /^(?:mailer-daemon|postmaster|no[._-]?reply)(?:[+._-].*)?$/i.test(sender) ||
    /^(?:(?:re|fw|fwd):\s*)*(?:automatic reply|auto(?:matic)?[ -]response|auto[ -]?reply|out of (?:the )?office|undeliver(?:able|ed)|delivery (?:status notification|failure|failed)|mail delivery (?:failed|failure)|returned mail|failure notice)(?:\b|[:：\s]|$)/i.test(
      message.subject,
    )
  );
}

export const MAILBOX_SETTINGS = 'support.mailboxes';
export const PENDING_MAIL_SETTINGS = 'support.pendingMail';
export const MAIL_OPERATIONS = 'support.mailOperations';

export function normalizeMessageId(value: string | undefined): string {
  return (value ?? '').trim().replace(/^<|>$/g, '');
}
/** How a mail is known again, whichever way it comes: by its Message-ID, or by the provider's id without one. */
export function mailDedupKey(message: {
  readonly internetMessageId?: string | null;
  readonly providerMessageId?: string | null;
}): string {
  const internet = normalizeMessageId(message.internetMessageId ?? undefined);
  return createHash('sha256')
    .update(
      internet ? `mid:${internet}` : `provider:${message.providerMessageId}`,
    )
    .digest('hex');
}
export function mailSubject(number: number, subject: string): string {
  // tickets.number formats the existing numeric ticket number as #<number>.
  return `[#${number}] ${subject
    .replace(/^(?:(?:re|fw|fwd):\s*|\[#\d+\]\s*)+/gi, '')
    .replace(/[\r\n]/g, ' ')
    .trim()}`;
}

const htmlText = compile({
  wordwrap: false,
  selectors: [{ selector: 'img', format: 'skip' }],
});

/**
 * A mail's text as tickets keep it, which their timeline renders as Markdown: no blank lines around it, at most one
 * between paragraphs, and each line break kept as one (two trailing spaces), since mail is written line by line and
 * Markdown would join the lines. The pending mail page shows mail the same way (`client/pages/support/mail/body.ts`).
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
 * A ticket's title for mail sent without a subject: said in the language the mail is written in, Chinese when its text
 * has Chinese in it. The title can be edited on the ticket, and replies then take it as their subject.
 */
export function noSubjectTitle(
  message: Pick<MailMessage, 'text' | 'html' | 'preview'>,
): string {
  const text = `${message.text ?? ''}${message.preview ?? ''}${message.html ?? ''}`;
  return /[\u3400-\u9fff]/u.test(text) ? '（无主题）' : '(No subject)';
}

/** Ticket conversations store plain text; HTML-only providers must not lose everything beyond their preview. */
export function mailBody(message: MailMessage): string {
  return mailText(
    message.text?.trim()
      ? message.text
      : message.html
        ? htmlText(message.html)
        : (message.text ?? message.preview ?? ''),
  );
}
