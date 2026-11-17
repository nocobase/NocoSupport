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

/** The file's references in a text, images and links alike, with the space inserted after them. */
export function withoutFile(markdown: string, id: string): string {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  return markdown.replace(
    new RegExp(`!?\\[[^\\]]*\\]\\(attachment://${escaped}\\) ?`, 'gu'),
    '',
  );
}

/** The text without the given files' references, in one pass: a restored draft's files, listed under it instead. */
export function withoutFiles(markdown: string, ids: Iterable<string>): string {
  const gone = new Set(ids);
  if (gone.size === 0) return markdown;
  return markdown.replace(
    /!?\[[^\]]*\]\(attachment:\/\/([^)\s]+)\) ?/gu,
    (reference, id: string) => (gone.has(id) ? '' : reference),
  );
}

/** The file a URL in the text names, if it names one. */
export const attachmentIdOf = (url: string): string | undefined =>
  ATTACHMENT.exec(url)?.[1];
