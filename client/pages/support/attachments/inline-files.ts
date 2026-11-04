import { type AnyExtension, mergeAttributes } from '@tiptap/core';
import { Image } from '@tiptap/extension-image';
import { StarterKit } from '@tiptap/starter-kit';

// A file written into a record's text, in its Markdown: `![name](attachment://<id>)` for an image and
// `[name](attachment://<id>)` for any other. It names the file rather than a URL, so it only ever shows a file of the record
// it is written on, through that record's own permission; any other address in the text is not loaded.

const ATTACHMENT = /^attachment:\/\/(.+)$/u;

export const attachmentUrl = (id: string): string => `attachment://${id}`;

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

/** The file a URL in the text names, if it names one. */
export const attachmentIdOf = (url: string): string | undefined =>
  ATTACHMENT.exec(url)?.[1];

/** An image whose source is one of the record's files: anything else (a pasted outside image) shows its text only. */
const AttachmentImage = Image.extend<{
  readonly fileUrl: (id: string) => string | undefined;
  readonly HTMLAttributes: Record<string, unknown>;
  readonly inline: boolean;
  readonly allowBase64: boolean;
  readonly resize: false;
}>({
  addOptions() {
    return {
      fileUrl: () => undefined,
      HTMLAttributes: {},
      inline: true,
      allowBase64: false,
      resize: false,
    };
  },
  renderHTML({ HTMLAttributes }) {
    const id = attachmentIdOf(String(HTMLAttributes.src ?? ''));
    return [
      'img',
      mergeAttributes(HTMLAttributes, {
        src: (id && this.options.fileUrl(id)) ?? '',
      }),
    ];
  },
});

/** What the editor adds to read and write files in the text; a file's `fileUrl` is what an image draws. */
export function inlineFileExtensions(
  fileUrl: (id: string) => string | undefined = () => undefined,
): AnyExtension[] {
  return [
    // Links to the record's files are links too; the rest as the editor sets them.
    StarterKit.configure({
      link: {
        openOnClick: false,
        autolink: true,
        protocols: ['mention', 'attachment'],
        HTMLAttributes: { rel: 'noreferrer', target: '_blank' },
      },
    }),
    AttachmentImage.configure({ fileUrl }),
  ];
}
