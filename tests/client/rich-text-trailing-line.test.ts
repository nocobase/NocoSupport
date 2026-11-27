import { Editor } from '@tiptap/core';
import { afterEach, expect, it } from 'vitest';

import { richTextExtensions } from '../../client/components/rich-text-markdown.js';

let editor: Editor | undefined;
afterEach(() => editor?.destroy());

it('keeps no empty line after a list the text ends with, which could not be deleted, while Enter still leaves the list', () => {
  editor = new Editor({
    extensions: richTextExtensions({ placeholder: () => '' }),
    content: '- **Version**: the latest commit, #58.',
    contentType: 'markdown',
  });
  expect(editor.getJSON().content?.map((node) => node.type)).toEqual([
    'bulletList',
  ]);
  // Enter on the last item, then on the empty one it opens: a paragraph after the list.
  editor.commands.focus('end');
  editor.commands.enter();
  editor.commands.enter();
  expect(editor.getJSON().content?.map((node) => node.type)).toEqual([
    'bulletList',
    'paragraph',
  ]);
});
