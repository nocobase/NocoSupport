import {
  type ComponentProps,
  lazy,
  type ReactElement,
  Suspense,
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

import { loadDescriptionEditor } from './description-editor-loader.js';

export type { DescriptionEditorHandle } from './description-editor.js';

const LoadedEditor = lazy(() =>
  loadDescriptionEditor().then((module) => ({
    default: module.DescriptionEditor,
  })),
);

/**
 * `DescriptionEditor`, loaded when first shown. While it loads, a placeholder of its height stands in its place, and a
 * `focus()` asked of it meanwhile is kept for when it is there, so a box opened by an action still takes the caret.
 */
export function DescriptionEditor({
  ref,
  ...props
}: ComponentProps<typeof Editor>): ReactElement {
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
  return (
    <Suspense
      fallback={
        <Skeleton
          aria-hidden
          className={cn(
            'w-full rounded-md',
            props.compact && (props.oneLine || props.short) ? 'h-9' : 'h-32',
            props.className,
          )}
        />
      }
    >
      <LoadedEditor ref={attach} {...props} />
    </Suspense>
  );
}
