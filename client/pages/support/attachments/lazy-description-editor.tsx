import {
  type ComponentProps,
  type ReactElement,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

import { Skeleton } from '#components/ui/skeleton';
import { cn } from 'cn';

import type {
  DescriptionEditor as Editor,
  DescriptionEditorHandle,
} from './description-editor.js';
import {
  loadDescriptionEditor,
  loadedDescriptionEditor,
} from './description-editor-loader.js';

export type { DescriptionEditorHandle } from './description-editor.js';

/**
 * `DescriptionEditor`, loaded when first shown. While it loads, a placeholder of its height stands in its place, and a
 * `focus()` asked of it meanwhile is kept for when it is there, so a box opened by an action still takes the caret.
 *
 * Not `React.lazy` with `Suspense`: React holds back showing what a Suspense boundary waited for, to show several
 * together, while Tiptap destroys an editor that is not on the page a moment after it was made. The editor would
 * appear already destroyed and the page break. Shown by an ordinary update once loaded, it appears as it is made.
 */
export function DescriptionEditor({
  ref,
  ...props
}: ComponentProps<typeof Editor>): ReactElement {
  const [loadedEditor, setLoadedEditor] = useState(
    () => loadedDescriptionEditor()?.DescriptionEditor,
  );
  useEffect(() => {
    if (loadedEditor) return;
    let live = true;
    void loadDescriptionEditor().then((module) => {
      if (live) setLoadedEditor(() => module.DescriptionEditor);
    });
    return () => {
      live = false;
    };
  }, [loadedEditor]);

  // The loaded editor's handle, set by React as it attaches the editor. That happens before Tiptap has mounted its
  // view, when a focus would throw, so a focus kept for the editor is handed over in an effect, which runs after.
  const loadedRef = useRef<DescriptionEditorHandle | null>(null);
  const [mounted, setMounted] = useState(false);
  const focusWantedRef = useRef(false);
  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        if (loadedRef.current) loadedRef.current.focus();
        else focusWantedRef.current = true;
      },
    }),
    [],
  );
  const attach = useCallback((handle: DescriptionEditorHandle | null) => {
    loadedRef.current = handle;
    setMounted(handle !== null);
  }, []);
  useEffect(() => {
    if (!mounted || !focusWantedRef.current) return;
    focusWantedRef.current = false;
    loadedRef.current?.focus();
  }, [mounted]);

  const LoadedEditor = loadedEditor;
  return LoadedEditor ? (
    <LoadedEditor ref={attach} {...props} />
  ) : (
    <Skeleton
      aria-hidden
      className={cn(
        'w-full rounded-md',
        props.compact && (props.oneLine || props.short) ? 'h-9' : 'h-32',
        props.className,
      )}
    />
  );
}
