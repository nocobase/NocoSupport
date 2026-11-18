import { THUMBNAIL_TYPES } from './types.js';

// A file written into a record's text, in its Markdown: `![name](attachment://<id>)` for an image and
// `[name](attachment://<id>)` for any other. It names the file rather than a URL, so it only ever shows a file of the record
// it is written on, through that record's own permission; any other address in the text is not loaded.

const ATTACHMENT = /^attachment:\/\/(.+)$/u;

export const attachmentUrl = (id: string): string => `attachment://${id}`;

/** A file as the text writes it: an image shown, any other file a link. */
export const fileMarkdown = (file: {
  readonly id: string;
  readonly filename: string;
  readonly mimeType: string;
}): string =>
  `${THUMBNAIL_TYPES.has(file.mimeType) ? '!' : ''}[${file.filename}](${attachmentUrl(file.id)})`;

/** The text with each file written as its name, for a line of plain text such as a preview. */
export const withFileNames = (markdown: string): string =>
  markdown.replace(/!?\[([^\]]*)\]\(attachment:\/\/[^)\s]+\)/gu, '$1');

/** The text holds a file. */
export const hasInlineFiles = (markdown: string): boolean =>
  markdown.includes('](attachment://');

/** The files the text holds. */
export function inlineFileIds(markdown: string): ReadonlySet<string> {
  return new Set(
    Array.from(
      markdown.matchAll(/\]\(attachment:\/\/([^)\s]+)\)/gu),
      (match) => match[1] ?? '',
    ),
  );
}

/** A record's files the text does not show already, to list beside it. */
export function filesOutsideText<T extends { readonly id: string }>(
  files: readonly T[] | undefined,
  markdown: string,
): readonly T[] | undefined {
  const inline = inlineFileIds(markdown);
  return files?.filter((file) => !inline.has(file.id));
}

/** A file to take out of a text: its id, and its name when known, which finds a label holding unmatched brackets. */
export type FileReference =
  string | { readonly id: string; readonly filename?: string };

// Where a reference's label ends and what follows: `](attachment://<id>)`.
const REFERENCE_END = /\]\(attachment:\/\/([^)\s]+)\)/gu;

/** The character at `at` is escaped by an odd run of backslashes before it. */
const isEscaped = (text: string, at: number): boolean => {
  let slashes = 0;
  for (let index = at - 1; index >= 0 && text[index] === '\\'; index -= 1)
    slashes += 1;
  return slashes % 2 === 1;
};

/** A label as read: Markdown's backslash escapes of punctuation undone. */
const unescapeLabel = (label: string): string =>
  label.replace(/\\([!-/:-@[-`{-~])/gu, '$1');

/**
 * Where the label closed at `close` opens, at or after `from` on the same line. The editor writes an image's name as it
 * is and a link's with its brackets escaped, so a name such as `review [prod].png` or `a]b.png` holds brackets of its
 * own: the opening bracket whose label reads as the file's name is the one, else the one that balances the brackets
 * between.
 */
function labelStart(
  text: string,
  from: number,
  close: number,
  filename: string | undefined,
): number | undefined {
  const lineStart = Math.max(from, text.lastIndexOf('\n', close - 1) + 1);
  if (filename !== undefined) {
    for (let at = close - 1; at >= lineStart; at -= 1) {
      if (
        text[at] === '[' &&
        !isEscaped(text, at) &&
        unescapeLabel(text.slice(at + 1, close)) === filename
      )
        return at;
    }
  }
  let depth = 0;
  for (let at = close - 1; at >= lineStart; at -= 1) {
    const char = text[at];
    if ((char !== '[' && char !== ']') || isEscaped(text, at)) continue;
    if (char === ']') depth += 1;
    else if (depth === 0) return at;
    else depth -= 1;
  }
  return undefined;
}

/**
 * The text without the given files' references, images and links alike, each with the space inserted after it, in one
 * pass: a restored draft's files, listed under it instead, or a file no longer among a text's uploads.
 */
export function withoutFiles(
  markdown: string,
  files: Iterable<FileReference>,
): string {
  const names = new Map<string, string | undefined>();
  for (const file of files) {
    if (typeof file === 'string') names.set(file, names.get(file));
    else names.set(file.id, file.filename ?? names.get(file.id));
  }
  if (names.size === 0) return markdown;
  let kept = '';
  let cursor = 0;
  for (const match of markdown.matchAll(REFERENCE_END)) {
    const close = match.index;
    const id = match[1] ?? '';
    if (!names.has(id) || isEscaped(markdown, close)) continue;
    const open = labelStart(markdown, cursor, close, names.get(id));
    if (open === undefined) continue;
    const start =
      open > cursor &&
      markdown[open - 1] === '!' &&
      !isEscaped(markdown, open - 1)
        ? open - 1
        : open;
    let end = close + match[0].length;
    if (markdown[end] === ' ') end += 1;
    kept += markdown.slice(cursor, start);
    cursor = end;
  }
  return kept + markdown.slice(cursor);
}

/** The file's references in a text, images and links alike, with the space inserted after them. */
export const withoutFile = (markdown: string, file: FileReference): string =>
  withoutFiles(markdown, [file]);

/** The file a URL in the text names, if it names one. */
export const attachmentIdOf = (url: string): string | undefined =>
  ATTACHMENT.exec(url)?.[1];
