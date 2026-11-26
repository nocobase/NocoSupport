import { PencilIcon } from 'lucide-react';
import { type ReactElement, type Ref, useRef, useState } from 'react';

import { cn } from 'cn';

/**
 * A record's title in its page's heading, edited where it is shown: a double-click (or the pencil after it) opens an
 * input in the heading's own type, Enter saves, Escape puts it back. A task's and a ticket's title are edited so. `ref`
 * is the focusable text the page moves focus to.
 */
export function InlineTitleText({
  title,
  label,
  requiredMessage,
  editable,
  editing,
  onEditingChange,
  save,
  saving,
  error,
  clearError,
  ref,
}: {
  readonly title: string;
  /** The input's name for screen readers. */
  readonly label: string;
  /** Said when the title is emptied. */
  readonly requiredMessage: string;
  readonly editable: boolean;
  readonly editing: boolean;
  readonly onEditingChange: (editing: boolean) => void;
  /** Saves the new title; `false` keeps it in editing, with the error the save left. */
  readonly save: (title: string) => Promise<boolean>;
  readonly saving: boolean;
  /** The last save's error. */
  readonly error?: string;
  readonly clearError: () => void;
  readonly ref?: Ref<HTMLSpanElement>;
}): ReactElement {
  const [value, setValue] = useState(title);
  const [empty, setEmpty] = useState(false);
  // Escape closes it without saving, even if the box's blur follows.
  const cancelledRef = useRef(false);
  // Opening it starts from the title as it is now.
  const [wasEditing, setWasEditing] = useState(editing);
  if (editing !== wasEditing) {
    setWasEditing(editing);
    if (editing) {
      setValue(title);
      setEmpty(false);
    }
  }

  async function commit(): Promise<void> {
    if (cancelledRef.current) return;
    const next = value.trim();
    if (!next) {
      setEmpty(true);
      return;
    }
    if (next === title) {
      onEditingChange(false);
      return;
    }
    if (await save(next)) onEditingChange(false);
  }
  function cancel(): void {
    cancelledRef.current = true;
    setEmpty(false);
    clearError();
    onEditingChange(false);
  }

  if (editing) {
    const shown = empty ? requiredMessage : error;
    return (
      // A box that grows with its text, so a long title wraps as the heading does; Enter saves rather than breaks.
      <textarea
        autoFocus
        rows={1}
        value={value}
        maxLength={255}
        aria-label={label}
        aria-invalid={shown ? true : undefined}
        title={shown}
        disabled={saving}
        className={cn(
          // The heading's own size and weight, so the line does not move when it opens.
          '-mx-1 block w-full min-w-0 resize-none rounded-md bg-transparent px-1 font-[inherit] leading-[inherit] [field-sizing:content] outline-none',
          'ring-1 ring-ring focus-visible:ring-3 focus-visible:ring-ring/50',
          shown && 'ring-destructive focus-visible:ring-destructive/40',
        )}
        onChange={(event) => {
          setValue(event.target.value);
          if (event.target.value.trim()) setEmpty(false);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            void commit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            cancel();
          }
        }}
        onFocus={() => {
          cancelledRef.current = false;
        }}
        onBlur={() => void commit()}
      />
    );
  }
  return (
    <span
      ref={ref}
      tabIndex={-1}
      className={cn('break-words outline-none', editable && 'cursor-text')}
      onDoubleClick={
        editable
          ? () => {
              // The double-click also selected a word; left alone, it would stay selected over the input.
              window.getSelection()?.removeAllRanges();
              onEditingChange(true);
            }
          : undefined
      }
    >
      {title}
    </span>
  );
}

/**
 * The pencil at the end of the title's last line, shown while the pointer is over the header. Inside the heading, so it
 * is left out of its name and of the tab order: it is the pointer's way in, beside the double-click, and the More
 * menu's Edit is everyone's.
 */
export function InlineTitlePencil({
  label,
  onEdit,
  inline = false,
}: {
  readonly label: string;
  readonly onEdit: () => void;
  /**
   * In the line with a width of its own, beside something else after the title (a ticket's translate control), where
   * the two are kept with its last word, rather than hung after it with none.
   */
  readonly inline?: boolean;
}): ReactElement {
  if (inline)
    return (
      <button
        type='button'
        aria-hidden='true'
        tabIndex={-1}
        title={label}
        // Shown with what it stands beside: while the header is pointed at on a wide screen with a mouse, else always.
        className='inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-opacity hover:bg-muted hover:text-foreground md:pointer-fine:opacity-0 dark:hover:bg-muted/50 md:pointer-fine:[header:hover_&]:opacity-100 [&_svg]:size-3.5'
        onClick={onEdit}
      >
        <PencilIcon />
      </button>
    );
  return (
    // As tall as the heading's line and centred in it, whatever the heading's size and leading: a fixed offset lines
    // up at one size only. Of no width, the pencil hung after it: hidden until the pointer comes, it must never push
    // itself onto a line of its own under a title that fills its last line, leaving that line looking empty.
    <span className='relative inline-block h-[1lh] w-0 align-top'>
      <button
        type='button'
        aria-hidden='true'
        tabIndex={-1}
        title={label}
        className='absolute top-1/2 left-1.5 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground dark:hover:bg-muted/50 [header:hover_&]:opacity-100 [&_svg]:size-3.5'
        onClick={onEdit}
      >
        <PencilIcon />
      </button>
    </span>
  );
}
