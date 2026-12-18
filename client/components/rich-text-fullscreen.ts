import { createContext, useContext } from 'react';

// What of the rich text editor is read outside it, kept apart from it so that reading it does not load the editor
// (Tiptap and ProseMirror) with the page: the editor loads when it is shown.

/**
 * Whether the editor around a toolbar fills the window, and how to change it; `RichTextFullscreenButton` reads it.
 */
export const FullscreenContext = createContext<{
  readonly on: boolean;
  readonly set: (on: boolean) => void;
} | null>(null);

/** Whether the editor this is in fills the window, for what it shows (its `aside`, its footer) to lay itself out. */
export function useRichTextFullscreen(): boolean {
  return useContext(FullscreenContext)?.on ?? false;
}

/** The look of a toolbar button, for buttons a caller adds to the toolbar (a picker's trigger, say) to match. */
export const RICH_TEXT_TOOL_CLASS =
  'size-7 min-w-7 rounded-md px-0 text-foreground/75 hover:bg-background hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs aria-expanded:bg-background aria-expanded:text-foreground [&_svg:not([class*=size-])]:size-4';
