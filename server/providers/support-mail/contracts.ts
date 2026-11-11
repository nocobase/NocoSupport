import { createHash } from 'node:crypto';
import type { MailMessage } from '@nocobase/app-plugin-mail';
import { compile } from 'html-to-text';

import { replyWithoutQuote } from './quote.js';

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

/**
 * A rule on a support mailbox's list of ignored senders: a whole address, or `@domain` for every address at exactly
 * that domain (not its subdomains). Kept lower case.
 */
export const IGNORED_SENDER = /^[^\s@]*@[^\s@]+\.[^\s@]+$/;
/** The rule of `rules` an address matches: the address itself, or its domain. */
export function ignoredSenderRule(
  rules: readonly string[],
  sender: string,
): string | undefined {
  const value = sender.trim().toLowerCase();
  const at = value.lastIndexOf('@');
  if (at < 1) return undefined;
  const domain = value.slice(at);
  return rules.find((rule) => rule === value || rule === domain);
}

/** An address on a mail, with the name it was given if any. */
// Types rather than interfaces, so a stored envelope passes as a record's JSON value.
export type MailAddress = {
  address: string;
  name?: string;
};
/** Who a mail came from and who it was copied to, as the ticket message it went into shows them. */
export type MailEnvelope = {
  from: MailAddress | null;
  cc: MailAddress[];
};

export function envelopeOf(
  message: Pick<MailMessage, 'from' | 'cc'>,
): MailEnvelope {
  const of = (
    value: { readonly address: string; readonly name?: string } | undefined,
  ): MailAddress | null => {
    const address = value?.address?.trim() ?? '';
    if (!address) return null;
    const name = value?.name?.trim() ?? '';
    return name ? { address, name } : { address };
  };
  return {
    from: of(message.from),
    cc: message.cc.map(of).filter((value) => value !== null),
  };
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
/**
 * A subject without what replying and forwarding put before it, in English, Chinese and German clients, nor the
 * `[#number]` of a ticket: what a ticket made from the mail is called. The client's `mailTitle`
 * (`client/pages/support/mail/body.ts`) is the same, so the claim form starts from the title the ticket would get.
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
export function mailSubject(number: number, subject: string): string {
  // tickets.number formats the existing numeric ticket number as #<number>.
  return `[#${number}] ${mailTitle(subject)}`;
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

/**
 * How much of a mail's text a ticket or pending mail shows. A longer body (a pasted log, a long forwarded thread) is
 * cut at a line break before this many characters: rendering megabytes of it stalls the page. The whole text stays in
 * the mail's record and is read on its own (`fullBodyLength` says it was cut).
 */
export const MAIL_BODY_SHOWN = 20_000;

/** The beginning of a mail's text that is shown, and the whole text's length when that is not all of it. */
export function shownMailBody(message: MailMessage): {
  text: string;
  fullLength: number | null;
} {
  const full = mailBody(message);
  if (full.length <= MAIL_BODY_SHOWN) return { text: full, fullLength: null };
  const lineBreak = full.lastIndexOf('\n', MAIL_BODY_SHOWN);
  let end = lineBreak > MAIL_BODY_SHOWN / 2 ? lineBreak : MAIL_BODY_SHOWN;
  // Never between the two halves of a character outside the basic plane.
  const code = full.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  // Counted as the whole text reads, without the Markdown line breaks.
  return {
    text: full.slice(0, end).trimEnd(),
    fullLength: full.replace(/ {2}\n/g, '\n').length,
  };
}

/**
 * What a reply joining a ticket shows: only what the customer newly wrote above the mail it quotes, which the ticket
 * holds already (`quoteHidden`), or the whole mail as `shownMailBody` gives it when no quote is told apart.
 */
export function shownReplyBody(message: MailMessage): {
  text: string;
  fullLength: number | null;
  quoteHidden: boolean;
} {
  const reply = replyWithoutQuote(message);
  if (reply === null) return { ...shownMailBody(message), quoteHidden: false };
  const shown = shownMailBody({ ...message, text: reply, html: undefined });
  return { ...shown, quoteHidden: true };
}

/** A mail's whole text as plain text, to be read on its own: what `mailBody` gives, without its Markdown line breaks. */
export function fullMailText(message: MailMessage): string {
  return mailBody(message).replace(/ {2}\n/g, '\n');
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
