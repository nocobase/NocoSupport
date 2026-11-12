import type { Editor } from '@tiptap/core';
import { useTiptap, useTiptapState } from '@tiptap/react';

// @tiptap/react 3.30.5 declares `useTiptap` and `useTiptapState` over `index_d_exports.Editor`, a name its own
// declarations do not export, so the editor they hand back has no type (TypeScript lets it pass as `any`; typed lint
// does not). These two say what it is, in one place. Remove them once @tiptap/react names `Editor` again.
/* eslint-disable @typescript-eslint/no-unnecessary-type-assertion -- the assertions name what the upstream declarations above lose */

/** The editor of the surrounding `Tiptap`. */
export function useTiptapEditor(): Editor {
  return (useTiptap() as { readonly editor: Editor }).editor;
}

/** What `select` reads of the surrounding `Tiptap`'s editor, again whenever the editor's state changes. */
export function useTiptapSelector<T>(
  select: (editor: Editor) => T,
  equal?: (a: T, b: T | null) => boolean,
): T {
  return useTiptapState(
    ({ editor }: { readonly editor: Editor }) => select(editor),
    equal,
  ) as T;
}
