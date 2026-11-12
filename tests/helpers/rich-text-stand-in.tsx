import {
  type ReactElement,
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';

import type { RichTextHandle } from '../../client/components/rich-text-editor.js';

// A browser's editing does not run in jsdom: page tests type into this stand-in for the rich text area, and what would be
// inserted at the caret lands at the end of its Markdown.
interface InsertedNode {
  readonly type: string;
  readonly text?: string;
  readonly attrs?: { readonly src?: string; readonly alt?: string };
  readonly marks?: readonly { readonly attrs: { readonly href: string } }[];
}
const markdownOf = (content: string | readonly InsertedNode[]): string =>
  typeof content === 'string'
    ? content
    : content
        .map((node) =>
          node.type === 'image'
            ? `![${node.attrs?.alt}](${node.attrs?.src})`
            : node.marks?.[0]
              ? `[${node.text}](${node.marks[0].attrs.href})`
              : (node.text ?? ''),
        )
        .join('');

export function RichTextStandIn({
  value,
  onChange,
  onSubmit,
  onEscape,
  disabled,
  'aria-label': label,
  footer,
  aside,
  ref,
}: {
  readonly value: string;
  readonly onChange: (markdown: string) => void;
  readonly onSubmit?: () => void;
  readonly onEscape?: () => void;
  readonly disabled?: boolean;
  readonly 'aria-label'?: string;
  /** What the editor holds under its text, such as a message box's send button. */
  readonly footer?: ReactNode;
  /** What is read beside the text, such as a translation's original. */
  readonly aside?: ReactNode;
  readonly ref?: Ref<RichTextHandle>;
}): ReactElement {
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const latestRef = useRef({ value, onChange });
  useEffect(() => {
    latestRef.current = { value, onChange };
  });
  const insert = (content: string | readonly InsertedNode[]) => ({
    run: () => {
      latestRef.current.onChange(latestRef.current.value + markdownOf(content));
      return true;
    },
  });
  useImperativeHandle(
    ref,
    () =>
      ({
        focus: () => boxRef.current?.focus(),
        clear: () => undefined,
        getMarkdown: () => latestRef.current.value,
        editor: () => ({
          view: {
            get dom() {
              return boxRef.current;
            },
          },
          chain: () => ({
            focus: () => ({
              insertContent: insert,
              insertContentAt: (
                _at: number,
                content: readonly InsertedNode[],
              ) => insert(content),
            }),
          }),
        }),
      }) as unknown as RichTextHandle,
    [],
  );
  return (
    <>
      <textarea
        ref={boxRef}
        aria-label={label}
        value={value}
        readOnly={disabled}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey))
            onSubmit?.();
          if (event.key === 'Escape') onEscape?.();
        }}
      />
      {aside}
      {footer}
    </>
  );
}
