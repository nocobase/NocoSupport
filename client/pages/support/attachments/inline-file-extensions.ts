import { type AnyExtension, mergeAttributes } from '@tiptap/core';
import { Image } from '@tiptap/extension-image';
import { StarterKit } from '@tiptap/starter-kit';

import { attachmentIdOf } from './inline-files.js';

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
      // As the editor's own (`rich-text-markdown.ts`): no empty paragraph kept after a closing list, which could not be
      // deleted.
      trailingNode: false,
    }),
    AttachmentImage.configure({ fileUrl }),
  ];
}
