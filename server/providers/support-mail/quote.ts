import { compile } from 'html-to-text';

import type { MailMessage } from '@nocobase/app-plugin-mail';

// What a customer newly wrote in a reply, without the earlier mail their program quoted beneath it: a reply joining a
// ticket keeps only that, since the earlier mail is on the ticket already. Each mail program quotes in its own way, so
// the quote is found by the markup it is wrapped in (Gmail, Apple Mail, Outlook, QQ Mail, Yahoo) and by the line that
// opens it in text (QQ Mail and Foxmail, NetEase, Outlook, Gmail and Apple Mail, in English and Chinese). What cannot be
// told apart is kept whole: losing what a customer wrote is worse than showing them a quote.

const MARK = '⁣QUOTE⁣';

// The elements mail programs put a quoted mail in, or open one with: everything from the first of them on is quoted.
const QUOTE_SELECTORS = [
  'blockquote',
  'div.gmail_quote',
  'div.gmail_quote_container',
  'div.yahoo_quoted',
  '#appendonsend',
  '#divRplyFwdMsg',
  '#mail-editor-reference-message-container',
  '#isReplyContent',
  '#isForwardContent',
  '#reply-content',
  'div.protonmail_quote',
];

const markedText = compile({
  wordwrap: false,
  formatters: {
    quoteMark: (_element, _walk, builder) => {
      builder.openBlock({ leadingLineBreaks: 1 });
      builder.addLiteral(MARK);
      builder.closeBlock({ trailingLineBreaks: 1 });
    },
  },
  selectors: [
    { selector: 'img', format: 'skip' },
    ...QUOTE_SELECTORS.map((selector) => ({ selector, format: 'quoteMark' })),
  ],
});

// A line that opens a quoted mail on its own.
const OPENERS = [
  // QQ Mail and Foxmail, Outlook, NetEase, Gmail's forward: `----- Original Message -----`, `---- 回复的原邮件 ----`.
  /^-{2,}\s*(?:original(?:\s+message)?|原始邮件|原邮件|回复的原邮件|forwarded message|转发的邮件|转发邮件信息)\s*-{2,}$/iu,
  // Gmail and Apple Mail: `On Wed, 11 Nov 2026 at 15:19, Ada <ada@example.test> wrote:`; NetEase and Chinese clients:
  // `在 2026-11-11 15:19:00，"Ada" <ada@example.test> 写道：`, `Ada 于2026年11月11日 周三 15:19写道：`.
  /^on\s.{4,300}\swrote:$/iu,
  /^在.{4,300}写道\s*[:：]$/u,
  /^.{1,300}于.{4,300}写道\s*[:：]$/u,
];

// The header block Outlook and others put above a quoted mail: `From:` followed shortly by when it was sent.
const FROM = /^\*?(?:from|发件人)\s*\*?\s*[:：]/iu;
const SENT = /^\*?(?:sent|date|发送时间|日期|时间)\s*\*?\s*[:：]/iu;

const isQuotedLine = (line: string) => /^>/u.test(line);

// The line a phone's mail program signs every mail with, left at the end of what is new: `Get Outlook for iOS`.
const DEVICE_SIGNATURE =
  /^(?:(?:get|获取)\s+outlook\s+(?:for|适用于)\s+(?:ios|android)|sent from my\s+\S+|发自我的\s*\S+|从我的\s*\S+\s*发送|sent from mail for windows)\s*(?:<[^>]*>)?$/iu;

/** Where the quoted mail starts in these lines, or -1 when nothing marks one. */
function quoteStart(lines: readonly string[]): number {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.includes(MARK)) return i;
    if (OPENERS.some((opener) => opener.test(line))) return i;
    // Gmail can break its attribution in two: `On …, Ada <ada@example.test>` then `wrote:`.
    const joined = `${line} ${(lines[i + 1] ?? '').trim()}`;
    if (/^on\s/iu.test(line) && OPENERS[1].test(joined)) return i;
    // An Outlook header: a rule or `From:`, and when it was sent within the next few lines.
    if (/^_{8,}$/u.test(line) && FROM.test((lines[i + 1] ?? '').trim()))
      return i;
    if (
      FROM.test(line) &&
      lines.slice(i + 1, i + 4).some((next) => SENT.test(next.trim()))
    )
      return i;
    // The rest is all `>` lines, as plain text quotes: from here on.
    if (
      isQuotedLine(line) &&
      lines.slice(i).every((rest) => !rest.trim() || isQuotedLine(rest.trim()))
    )
      return i;
  }
  return -1;
}

/**
 * The text a customer newly wrote above the mail their reply quotes, or null when no quote is found or nothing is left
 * above it (a reply written into the quote, say), so the whole mail is kept.
 */
export function replyWithoutQuote(
  message: Pick<MailMessage, 'text' | 'html'>,
): string | null {
  const candidates = [
    message.text?.trim() ? message.text : null,
    message.html ? markedText(message.html) : null,
  ];
  for (const text of candidates) {
    if (!text) continue;
    // QQ Mail writes its text part's spaces as `&nbsp;`, its quote's opening line too.
    const lines = text
      .replace(/\r\n?/gu, '\n')
      .replace(/&nbsp;|\u00a0/gu, ' ')
      .split('\n');
    const start = quoteStart(lines);
    if (start < 0) continue;
    const kept = lines.slice(0, start);
    while (kept.length && !kept.at(-1)!.trim()) kept.pop();
    if (kept.length && DEVICE_SIGNATURE.test(kept.at(-1)!.trim())) kept.pop();
    const above = kept.join('\n').replaceAll(MARK, '').trim();
    return above || null;
  }
  return null;
}
