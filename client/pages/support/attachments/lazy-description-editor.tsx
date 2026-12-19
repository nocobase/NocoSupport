import {
  type ComponentProps,
  type ReactElement,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

import { useTranslation } from '@nocobase/i18n/client';

import { Button } from '#components/ui/button';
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
 * Should it fail to load (the connection dropped, or a new release replaced its file), the place says so and offers to
 * try again, instead of waiting forever.
 *
 * Not `React.lazy` with `Suspense`: React holds back showing what a Suspense boundary waited for, to show several
 * together, while Tiptap destroys an editor that is not on the page a moment after it was made. The editor would
 * appear already destroyed and the page break. Shown by an ordinary update once loaded, it appears as it is made.
 */
export function DescriptionEditor({
  ref,
  ...props
}: ComponentProps<typeof Editor>): ReactElement {
  const { t } = useTranslation();
  const [loadedEditor, setLoadedEditor] = useState(
    () => loadedDescriptionEditor()?.DescriptionEditor,
  );
  // Tiptap handles typing, rich paste and serialization synchronously. Only a
  // document coming from outside the editor (initial draft, reset or reload)
  // needs the Markdown lexer. Never parse a controlled echo of our own output.
  const [emitted, setEmitted] = useState('');
  const [parserReady, setParserReady] = useState(false);
  const needsParser = !parserReady && !!props.value && props.value !== emitted;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if ((loadedEditor && !needsParser) || failed) return;
    let live = true;
    void Promise.all([
      loadDescriptionEditor(),
      needsParser ? import('@tiptap/markdown') : undefined,
    ]).then(
      ([module]) => {
        if (!live) return;
        if (needsParser) setParserReady(true);
        setLoadedEditor(() => module.DescriptionEditor);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [loadedEditor, failed, needsParser]);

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

  if (!props.value && emitted) setEmitted('');
  const LoadedEditor = needsParser ? undefined : loadedEditor;
  const height =
    props.compact && (props.oneLine || props.short) ? 'h-9' : 'h-32';
  if (!LoadedEditor && failed)
    return (
      <div
        role='alert'
        className={cn(
          'flex w-full items-center justify-center gap-2 rounded-md border border-dashed px-3 text-sm text-muted-foreground',
          height,
          props.className,
        )}
      >
        {t('attachments.editor.loadFailed')}
        <Button
          type='button'
          variant='outline'
          size='sm'
          onClick={() => setFailed(false)}
        >
          {t('attachments.editor.loadAgain')}
        </Button>
      </div>
    );
  return LoadedEditor ? (
    <LoadedEditor
      ref={attach}
      {...props}
      onChange={(markdown) => {
        setEmitted(markdown);
        props.onChange(markdown);
      }}
    />
  ) : (
    <Skeleton
      aria-hidden
      className={cn('w-full rounded-md', height, props.className)}
    />
  );
}
