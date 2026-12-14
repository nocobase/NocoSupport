import { PencilIcon } from 'lucide-react';
import { type ReactElement, type Ref, useRef, useState } from 'react';

import { Button } from '#components/ui/button';
import { Textarea } from '#components/ui/textarea';

/**
 * A record's title in its page's heading, edited where it is shown: the pencil after it opens an
 * input in the heading's own type, Enter saves, Escape puts it back. A task's and a ticket's title are edited so. `ref`
 * is the focusable text the page moves focus to.
 */
export function InlineTitleText({
  title,
  label,
  requiredMessage,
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
      <Textarea
        autoFocus
        rows={1}
        value={value}
        maxLength={255}
        aria-label={label}
        aria-invalid={shown ? true : undefined}
        title={shown}
        disabled={saving}
        // Under the application's one focus rule (`client/styles.css`): a half-strength border and a light halo, as
        // every other field shows when it has focus. An invalid title takes the primitive's own red.
        // The heading's own size, weight and leading, and margins taking back the border and padding, so the line does
        // not move when it opens. Nothing of the primitive's field look: no minimum height, padding, ground, or dimming
        // while the title saves.
        className='-mx-1.25 -my-px block min-h-0 w-full min-w-0 resize-none rounded-md border-ring/50 bg-transparent px-1 py-0 font-[inherit] text-[length:inherit] leading-[inherit] disabled:cursor-default disabled:bg-transparent disabled:opacity-100 md:text-[length:inherit] dark:bg-transparent dark:disabled:bg-transparent'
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
    // Edited only through the pencil after it: a double-click selects a word, as it does in any text.
    <span ref={ref} tabIndex={-1} className='break-words outline-none'>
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
      <Button
        type='button'
        variant='ghost'
        size='icon-xs'
        aria-hidden='true'
        tabIndex={-1}
        title={label}
        // Shown with what it stands beside: while the header is pointed at on a wide screen with a mouse, else always.
        className='rounded-md text-muted-foreground transition-opacity md:pointer-fine:opacity-0 md:pointer-fine:[header:hover_&]:opacity-100'
        onClick={onEdit}
      >
        <PencilIcon className='size-3.5' />
      </Button>
    );
  return (
    // As tall as the heading's line and centred in it, whatever the heading's size and leading: a fixed offset lines
    // up at one size only. Of no width, the pencil hung after it: hidden until the pointer comes, it must never push
    // itself onto a line of its own under a title that fills its last line, leaving that line looking empty.
    <span className='relative inline-block h-[1lh] w-0 align-top'>
      <Button
        type='button'
        variant='ghost'
        size='icon-xs'
        aria-hidden='true'
        tabIndex={-1}
        title={label}
        // Centred on the line, and kept there while pressed.
        className='absolute top-1/2 left-1.5 -translate-y-1/2 rounded-md text-muted-foreground opacity-0 transition-opacity active:not-aria-[haspopup]:-translate-y-1/2 [header:hover_&]:opacity-100'
        onClick={onEdit}
      >
        <PencilIcon className='size-3.5' />
      </Button>
    </span>
  );
}
