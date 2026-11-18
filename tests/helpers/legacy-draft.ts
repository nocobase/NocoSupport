import { Editor, type JSONContent } from '@tiptap/core';

import {
  editorMarkdown,
  mergeExtensions,
  richTextExtensions,
} from '../../client/components/rich-text-markdown.js';
import { inlineFileExtensions } from '../../client/pages/support/attachments/inline-file-extensions.js';
import { attachmentUrl } from '../../client/pages/support/attachments/inline-files.js';
import {
  type AttachedFile,
  THUMBNAIL_TYPES,
} from '../../client/pages/support/attachments/types.js';

// A draft saved before a reply's files went under its text: the files were written into it, and what the draft holds
// is what the editor wrote back, an image's name as it is and a link's with its brackets escaped.

/** A file a draft kept, uploaded and not yet sent. */
export const draftFile = (
  id: string,
  filename: string,
  mimeType: string,
): AttachedFile => ({
  id,
  filename,
  ext: filename.split('.').pop() ?? '',
  mimeType,
  size: 10,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  contentUrl: `/files/${id}`,
  inline: false,
});

/** A file as the editor put it in: an image showing it, any other file a link carrying its name. */
const fileNode = (file: AttachedFile): JSONContent =>
  THUMBNAIL_TYPES.has(file.mimeType)
    ? {
        type: 'image',
        attrs: { src: attachmentUrl(file.id), alt: file.filename },
      }
    : {
        type: 'text',
        text: file.filename,
        marks: [{ type: 'link', attrs: { href: attachmentUrl(file.id) } }],
      };

/** The draft the editor saved with these files put into it: `See <file> here and <file> then <file>`. */
export function editorDraft(files: readonly AttachedFile[]): string {
  const words = ['See ', ' here and ', ' then '];
  const editor = new Editor({
    extensions: mergeExtensions(richTextExtensions(), inlineFileExtensions()),
    content: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: files.flatMap((file, index) => [
            { type: 'text', text: words[index] ?? ' ' },
            fileNode(file),
          ]),
        },
      ],
    },
  });
  try {
    return editorMarkdown(editor);
  } finally {
    editor.destroy();
  }
}
