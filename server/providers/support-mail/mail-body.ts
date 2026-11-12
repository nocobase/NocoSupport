import { compile } from 'html-to-text';
import { Marked, type Tokens } from 'marked';

// What a ticket's mail says, as HTML and plain text both, so a mail program shows the formatting people wrote in the
// reply box rather than its Markdown marks, and one that reads text alone still reads it cleanly.

const escape = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

// Only addresses a mail may point to; anything else stays as its words.
const SAFE_LINK = /^(?:https?:|mailto:)/iu;

const markdown = new Marked({
  gfm: true,
  // Mail is read line by line: a line break written is a line break shown.
  breaks: true,
  renderer: {
    // Markup typed into the text is shown as written, never run.
    html({ text }: Tokens.HTML | Tokens.Tag) {
      return escape(text);
    },
    link({ href, title, tokens }: Tokens.Link) {
      const words = this.parser.parseInline(tokens);
      if (!SAFE_LINK.test(href)) return words;
      const titled = title ? ` title="${escape(title)}"` : '';
      return `<a href="${escape(href)}"${titled}>${words}</a>`;
    },
    // No image is loaded from elsewhere, so a reply cannot carry a tracking picture: a picture reads as its link.
    image({ href, text }: Tokens.Image) {
      const words = escape(text || href);
      return SAFE_LINK.test(href)
        ? `<a href="${escape(href)}">${words}</a>`
        : words;
    },
  },
});

const toText = compile({
  wordwrap: false,
  selectors: [
    { selector: 'a', options: { hideLinkHrefIfSameAsText: true } },
    { selector: 'img', format: 'skip' },
  ],
});

/** A file written into the text (`[name](attachment://id)`) goes as an attachment of the mail: here, its name. */
const withFileNames = (text: string): string =>
  text.replace(/!?\[([^\]]*)\]\(attachment:\/\/[^)\s]+\)/gu, '$1');

/** A reply written in the reply box, in Markdown: the mail's HTML and its plain text. */
export function replyMail(text: string): { html: string; text: string } {
  const html = markdown.parse(withFileNames(text), { async: false });
  return { html, text: toText(html).trim() };
}

const paragraphs = (text: string): string =>
  text
    .replace(/\r\n?/gu, '\n')
    .trim()
    .split(/\n{2,}/u)
    .map((paragraph) => `<p>${escape(paragraph).replaceAll('\n', '<br>')}</p>`)
    .join('\n');

/** Text written as plain text, such as an acknowledgement: its lines and paragraphs kept, nothing read as markup. */
export function plainMail(text: string): { html: string; text: string } {
  return { html: paragraphs(text), text };
}

/** The mail a reply answers, quoted beneath it as mail programs quote: who wrote it and when, then its text. */
export type QuotedMail = {
  readonly from: { readonly address: string; readonly name?: string } | null;
  readonly at: Date | null;
  readonly text: string;
};

/**
 * When the quoted mail was written, as the server's clock reads, its offset spelled out: the attribution line has no
 * language of its own (a mailbox has none to write it in), so no "wrote" either, only who and when.
 */
const quotedAt = (at: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const offset = -at.getTimezoneOffset();
  const sign = offset < 0 ? '-' : '+';
  return (
    `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ` +
    `${pad(at.getHours())}:${pad(at.getMinutes())} ` +
    `(UTC${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)})`
  );
};

/**
 * An acknowledgement, plain text, with the mail it answers quoted beneath it, so whoever reads it without the
 * conversation beside it (a mail program that does not group by thread, someone copied in) sees what it is about.
 * Gmail's and Apple Mail's quote markers let both fold the quote away.
 */
export function quotingMail(
  text: string,
  quoted: QuotedMail | null,
): { html: string; text: string } {
  const body = quoted?.text.replace(/\r\n?/gu, '\n').trim() ?? '';
  if (!quoted || !body) return plainMail(text);
  const who = quoted.from
    ? quoted.from.name
      ? `${quoted.from.name} <${quoted.from.address}>`
      : quoted.from.address
    : '';
  const attribution = [who, quoted.at ? quotedAt(quoted.at) : '']
    .filter(Boolean)
    .join(' · ');
  const quotedLines = body
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n');
  return {
    html:
      `${paragraphs(text)}\n<div class="gmail_quote">` +
      (attribution ? `<p>${escape(attribution)}</p>` : '') +
      '<blockquote type="cite" style="margin:0 0 0 .8ex;border-left:1px solid #ccc;padding-left:1ex">' +
      `${paragraphs(body)}</blockquote></div>`,
    text: `${text.trimEnd()}\n\n${attribution ? `${attribution}\n` : ''}${quotedLines}`,
  };
}

/**
 * The text `quotingMail` wrote, without the mail it quoted beneath: the lines quoted (`>`) at its end, and the line
 * naming who wrote them and when, if there is one. A text that quoted nothing is given back as it is.
 */
export function unquotedText(text: string): string {
  const lines = text.replace(/\r\n?/gu, '\n').split('\n');
  let end = lines.length;
  while (end > 0 && lines[end - 1]!.startsWith('>')) end -= 1;
  if (end === lines.length) return text;
  // The attribution stands on the line above the quote, after a blank line.
  if (end > 1 && lines[end - 1]!.trim() && !lines[end - 2]!.trim()) end -= 1;
  return lines.slice(0, end).join('\n').trimEnd();
}
