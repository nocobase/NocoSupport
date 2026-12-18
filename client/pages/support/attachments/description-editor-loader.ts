// The rich text editor (Tiptap and ProseMirror) is the largest part of any page that shows it, and most pages show it
// only once a form or a reply box is opened: it loads then, not with the page. Kept apart from the component that
// shows it, so that file exports components only.

type EditorModule = typeof import('./description-editor.js');

let loaded: EditorModule | undefined;

/** Loads the editor's module, once. */
export const loadDescriptionEditor = (): Promise<EditorModule> =>
  import('./description-editor.js').then((module) => (loaded = module));

/** The editor's module when it has loaded, so a box opened later shows the editor at once. */
export const loadedDescriptionEditor = (): EditorModule | undefined => loaded;

/**
 * Starts loading the editor before it is shown, as when the person is about to open what holds it. A failure here is
 * left to the box once shown, which loads it again and says so if it still fails.
 */
export const preloadDescriptionEditor = (): void => {
  loadDescriptionEditor().catch(() => undefined);
};
