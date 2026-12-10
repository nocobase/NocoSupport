import type { Editor, JSONContent } from '@tiptap/core';
import { FileHandler } from '@tiptap/extension-file-handler';
import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { PaperclipIcon } from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import {
  RichTextBlockTools,
  RichTextEditor,
  type RichTextHandle,
  RichTextHeadingMenu,
  RichTextInlineTools,
  type RichTextLabels,
  type RichTextMention,
  RichTextToolbar,
  RichTextFullscreenButton,
  RichTextToolbarButton,
  RichTextToolbarSeparator,
} from '#components/rich-text-editor';
import { cn } from 'cn';

import { EmojiButton } from './emoji-button.js';
import { LinkButton } from './link-button.js';
import { inlineFileExtensions } from './inline-file-extensions.js';
import { attachmentUrl, inlineFileIds, withoutFile } from './inline-files.js';
import { type AttachedFile, THUMBNAIL_TYPES } from './types.js';
import type { PendingFiles } from './use-pending-files.js';

const fileContent = (file: AttachedFile): JSONContent[] => [
  THUMBNAIL_TYPES.has(file.mimeType)
    ? {
        type: 'image',
        attrs: { src: attachmentUrl(file.id), alt: file.filename },
      }
    : {
        type: 'text',
        text: file.filename,
        marks: [{ type: 'link', attrs: { href: attachmentUrl(file.id) } }],
      },
  { type: 'text', text: ' ' },
];

/** What the editor's extensions, created once, read at the time they run. */
class Live {
  readonly #files = new Map<string, AttachedFile>();
  #add: PendingFiles['addAll'] | undefined;
  file(id: string): AttachedFile | undefined {
    return this.#files.get(id);
  }
  know(files: readonly AttachedFile[]): void {
    for (const file of files) this.#files.set(file.id, file);
  }
  #refuse: (() => void) | undefined;

  /** What a file dropped or pasted where none can be added does instead. */
  setRefuse(refuse: (() => void) | undefined): void {
    this.#refuse = refuse;
  }

  setAdd(add: PendingFiles['addAll'] | undefined): void {
    this.#add = add;
  }
  #below = false;
  /** Files listed under the text rather than written into it (`filesBelow`). */
  setBelow(below: boolean): void {
    this.#below = below;
  }
  /** Uploads each file and puts it at the caret, or where it was dropped, once it has; or only uploads it, when below. */
  insert(editor: Editor, files: readonly File[], at?: number): void {
    if (!this.#add) {
      if (files.length > 0) this.#refuse?.();
      return;
    }
    for (const upload of this.#add?.(files) ?? [])
      void upload.then((record) => {
        if (!record) return;
        this.know([record]);
        if (this.#below) return;
        const chain = editor.chain().focus();
        (at === undefined
          ? chain.insertContent(fileContent(record))
          : chain.insertContentAt(at, fileContent(record))
        ).run();
      });
  }
}

export interface DescriptionEditorHandle {
  readonly focus: () => void;
}

/**
 * A ticket's description: rich text kept as Markdown, with files where they are written about. A pasted or dropped file,
 * or one from the toolbar, uploads through `pending` and goes in at the caret once it has, an image shown and any other
 * file as a link. The text is the list of files: what is taken out of it does not go with the form (`inlineFileIds`).
 * Without `pending` (editing a ticket) no file is added and `files` draws the ones the text already holds. A file refused
 * after it went in comes out of the text, its chip saying why.
 */
export function DescriptionEditor({
  id,
  value,
  onChange,
  pending,
  files,
  invalid = false,
  label,
  placeholder,
  disabled = false,
  onSubmit,
  onEscape,
  compact = false,
  oneLine = false,
  short = false,
  className,
  ref,
  filesRefused,
  filesBelow = false,
  onMentionSearch,
  mentionPlacement,
  footer,
  aside,
}: {
  readonly id: string;
  readonly value: string;
  readonly onChange: (markdown: string) => void;
  readonly pending?: PendingFiles;
  readonly files?: readonly AttachedFile[];
  readonly invalid?: boolean;
  /** The editor's accessible name: its label does not reach a rich text area by itself. */
  readonly label: string;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  /** ⌘/Ctrl + Enter. */
  readonly onSubmit?: () => void;
  readonly onEscape?: () => void;
  /** Short and scrolling, for a box under a conversation. */
  readonly compact?: boolean;
  /** With `compact`: one line while empty, growing as it is written. */
  readonly oneLine?: boolean;
  /** With `compact`: while empty, one line on a phone and two from md up, growing as it is written. */
  readonly short?: boolean;
  /** On the editor's frame, such as a background where it does not sit on a card. */
  readonly className?: string;
  readonly ref?: Ref<DescriptionEditorHandle>;
  /** Said when files are dropped or pasted on an editor that takes none, such as a new GitHub issue's. */
  readonly filesRefused?: string;
  /**
   * Files listed under the text, as the uploads beside it, rather than written into it: for a ticket's reply or note,
   * whose files every channel shows under its words or after them, so the box reads as the customer will see it.
   */
  readonly filesBelow?: boolean;
  /** Colleagues for `@`, written as mention links (`rich-text-markdown.ts`); without it `@` opens nothing. */
  readonly onMentionSearch?: (
    query: string,
  ) => Promise<readonly RichTextMention[]>;
  readonly mentionPlacement?: 'above' | 'below';
  /** Inside the editor's frame under the text, such as the send button of a message box. */
  readonly footer?: ReactNode;
  /** Read beside the text: under it, or a column of its own in full screen (`RichTextEditor`'s `aside`). */
  readonly aside?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const editorRef = useRef<RichTextHandle>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // The editor reads its extensions once; they reach the current files and form through this.
  const held = [
    ...(files ?? []),
    ...(pending?.items ?? []).flatMap((item) =>
      item.record ? [item.record] : [],
    ),
  ];
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [live] = useState(() => {
    // Known before the editor first draws its value.
    const created = new Live();
    created.know(held);
    return created;
  });
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [extensions] = useState(() => [
    ...inlineFileExtensions((fileId) => live.file(fileId)?.contentUrl),
    FileHandler.configure({
      onPaste: (editor, dropped) => live.insert(editor, dropped),
      onDrop: (editor, dropped, at) => live.insert(editor, dropped, at),
    }),
  ]);

  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    live.setRefuse(
      filesRefused
        ? () => toaster.show({ type: 'warning', title: filesRefused })
        : undefined,
    );
  }, [live, filesRefused, toaster]);

  // Each add first lets go of uploads taken out of the text, which nothing lists any more and would hold the file limit.
  const add = pending?.addAll;
  const remove = pending?.remove;
  const heldItemsRef = useRef(pending?.items ?? []);
  useEffect(() => {
    heldItemsRef.current = pending?.items ?? [];
  });
  useEffect(() => {
    if (!add || !remove) {
      live.setAdd(undefined);
      return;
    }
    live.setAdd((files) => {
      // Listed below the text, an upload stays whether or not the text names it.
      if (!filesBelow) {
        const inline = inlineFileIds(valueRef.current);
        for (const item of heldItemsRef.current)
          if (item.status === 'done' && !inline.has(item.record?.id ?? ''))
            remove(item.key);
      }
      return add(files);
    });
  }, [live, add, remove, filesBelow]);
  useEffect(() => {
    live.setBelow(filesBelow);
  }, [live, filesBelow]);

  // Before the editor's effects read a new value, so what it draws can be found.
  const heldFiles = held.map((file) => file.id).join(' ');
  const heldRef = useRef(held);
  useLayoutEffect(() => {
    heldRef.current = held;
  });
  useLayoutEffect(() => {
    live.know(heldRef.current);
  }, [live, heldFiles]);

  // A file no longer among the uploads (refused after it went in) comes out of the text.
  const doneIds = (pending?.ids ?? []).join(' ');
  const previousIdsRef = useRef(doneIds);
  useEffect(() => {
    const done = doneIds.split(' ');
    const gone = previousIdsRef.current
      .split(' ')
      .filter((item) => item && !done.includes(item));
    previousIdsRef.current = doneIds;
    if (gone.length === 0) return;
    const next = gone.reduce(
      (text, id) => withoutFile(text, live.file(id) ?? id),
      valueRef.current,
    );
    if (next !== valueRef.current) onChangeRef.current(next);
  }, [doneIds, live]);

  // The label and the form's focus-on-error find the rich text area by its id, as they would an input.
  useEffect(() => {
    const dom = editorRef.current?.editor()?.view.dom;
    if (!dom) return;
    dom.id = id;
    if (invalid) dom.setAttribute('aria-invalid', 'true');
    else dom.removeAttribute('aria-invalid');
  }, [id, invalid]);
  useImperativeHandle(
    ref,
    () => ({ focus: () => editorRef.current?.focus() }),
    [],
  );

  const labels: RichTextLabels = {
    mentionList: t('attachments.editor.mentionList'),
    noMatches: t('support.picker.empty'),
    toolbar: t('attachments.editor.toolbar'),
    uploading: t('attachments.editor.uploading'),
    tools: {
      bold: t('attachments.editor.bold'),
      italic: t('attachments.editor.italic'),
      strike: t('attachments.editor.strike'),
      code: t('attachments.editor.code'),
      bulletList: t('attachments.editor.bulletList'),
      orderedList: t('attachments.editor.orderedList'),
      quote: t('attachments.editor.quote'),
    },
    heading: {
      menu: t('attachments.editor.heading.menu'),
      paragraph: t('attachments.editor.heading.paragraph'),
      h1: t('attachments.editor.heading.h1'),
      h2: t('attachments.editor.heading.h2'),
      h3: t('attachments.editor.heading.h3'),
    },
    fullscreen: t('attachments.editor.fullscreen'),
    exitFullscreen: t('attachments.editor.exitFullscreen'),
  };

  return (
    <>
      <RichTextEditor
        ref={editorRef}
        value={value}
        onChange={onChange}
        extensions={extensions}
        labels={labels}
        aria-label={label}
        placeholder={placeholder}
        disabled={disabled}
        onSubmit={onSubmit}
        onEscape={onEscape}
        onMentionSearch={onMentionSearch}
        mentionPlacement={mentionPlacement}
        footer={footer}
        aside={aside}
        className={cn(className, invalid && 'border-destructive')}
        contentClassName={cn(
          compact
            ? cn(
                'max-h-64 overflow-y-auto',
                oneLine
                  ? 'min-h-0'
                  : short
                    ? 'min-h-10 md:min-h-16'
                    : 'min-h-24',
              )
            : 'min-h-32',
          '[&_img]:my-1 [&_img]:inline-block [&_img]:max-h-80 [&_img]:max-w-full [&_img]:rounded-md [&_img]:border [&_img.ProseMirror-selectednode]:ring-2 [&_img.ProseMirror-selectednode]:ring-ring',
        )}
        toolbar={() => (
          <RichTextToolbar label={labels.toolbar}>
            <RichTextHeadingMenu labels={labels} />
            <RichTextToolbarSeparator />
            <RichTextInlineTools labels={labels} />
            <LinkButton />
            <RichTextToolbarSeparator />
            <RichTextBlockTools labels={labels} />
            <RichTextToolbarSeparator />
            <EmojiButton
              disabled={disabled}
              onPick={(emoji) =>
                editorRef.current
                  ?.editor()
                  ?.chain()
                  .focus()
                  .insertContent(emoji)
                  .run()
              }
            />
            {pending ? (
              <>
                <RichTextToolbarButton
                  label={t('attachments.editor.insertFile')}
                  icon={PaperclipIcon}
                  run={() => inputRef.current?.click()}
                />
              </>
            ) : null}
            <RichTextFullscreenButton labels={labels} />
          </RichTextToolbar>
        )}
      />
      {pending ? (
        <input
          ref={inputRef}
          type='file'
          multiple
          hidden
          aria-hidden='true'
          tabIndex={-1}
          data-testid='attach-files-input'
          onChange={(event) => {
            const editor = editorRef.current?.editor();
            const chosen = Array.from(event.target.files ?? []);
            event.target.value = '';
            if (editor) live.insert(editor, chosen);
          }}
        />
      ) : null}
    </>
  );
}
