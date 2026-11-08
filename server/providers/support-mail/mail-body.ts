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

/** Text written as plain text, such as an acknowledgement: its lines and paragraphs kept, nothing read as markup. */
export function plainMail(text: string): { html: string; text: string } {
  const html = text
    .replace(/\r\n?/gu, '\n')
    .trim()
    .split(/\n{2,}/u)
    .map((paragraph) => `<p>${escape(paragraph).replaceAll('\n', '<br>')}</p>`)
    .join('\n');
  return { html, text };
}
