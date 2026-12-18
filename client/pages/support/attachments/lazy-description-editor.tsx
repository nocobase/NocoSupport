import {
  type ComponentProps,
  lazy,
  type ReactElement,
  Suspense,
  useCallback,
  useImperativeHandle,
  useRef,
} from 'react';

import { Skeleton } from '#components/ui/skeleton';
import { cn } from 'cn';

import type {
  DescriptionEditor as Editor,
  DescriptionEditorHandle,
} from './description-editor.js';

export type { DescriptionEditorHandle } from './description-editor.js';

// The rich text editor (Tiptap and ProseMirror) is the largest part of any page that shows it, and most pages show it
// only once a form or a reply box is opened: it loads then, not with the page.
const load = () => import('./description-editor.js');
const LoadedEditor = lazy(() =>
  load().then((module) => ({ default: module.DescriptionEditor })),
);

/** Starts loading the editor before it is shown, as when the person is about to open what holds it. */
export const preloadDescriptionEditor = (): void => {
  void load();
};

/**
 * `DescriptionEditor`, loaded when first shown. While it loads, a placeholder of its height stands in its place, and a
 * `focus()` asked of it meanwhile is kept for when it is there, so a box opened by an action still takes the caret.
 */
export function DescriptionEditor({
  ref,
  ...props
}: ComponentProps<typeof Editor>): ReactElement {
  const loadedRef = useRef<DescriptionEditorHandle | null>(null);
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
    if (handle && focusWantedRef.current) {
      focusWantedRef.current = false;
      handle.focus();
    }
  }, []);
  return (
    <Suspense
      fallback={
        <Skeleton
          aria-label={props.label}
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
