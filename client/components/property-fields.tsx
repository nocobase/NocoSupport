// UI Library item `@nocobase/property-fields`, with optional application additions (default behavior unchanged):
// `PropertyRow`'s `onCopy`, so a copy is confirmed in a toast; and for `PropertyText` and `PropertyLink`, an
// `onChange` that may answer a promise, whose `false` keeps an inline value in editing with what was typed, plus an
// `error` shown under it meanwhile (customers design I-6); and `PropertyOption.group`, which lists `PropertySelect`
// options under a heading per group (the ticket status row); and in an inline card, every editable value's pencil
// beside the copy button on hover (not only a link's), the value shaded with its row, and rows copyable unless
// `copyable={false}` (a switch's or an option's row never offers to copy); `PropertyText`'s `multiline`, a growing
// box for a long one-line value, and its `copyOnClick`, a value a click copies through its row's copy button; and
// `PropertyLink`'s `display`, what its chip says. Reapply them when the item is updated.
import { copyText } from '@nocobase/app-client';

import { format, type Locale } from 'date-fns';
import {
  BotIcon,
  CalendarIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  Loader2Icon,
  PencilLineIcon,
  XIcon,
} from 'lucide-react';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';

import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from '#components/ui/avatar';
import { Button, buttonVariants } from '#components/ui/button';
import { Calendar } from '#components/ui/calendar';
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from '#components/ui/combobox';
import { Input } from '#components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Textarea } from '#components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { avatarInitials, avatarTextSize, avatarTone } from '#lib/avatar';
import { cn } from 'cn';

import { FadingText } from './long-text.js';

/** The words the fields show; `createNamed` fills `{name}`, and `edit` and `open` fill `{label}`. */
export interface PropertyFieldLabels {
  readonly saving: string;
  readonly createNamed: string;
  readonly noOptions: string;
  /** What a field of options says it does when typed into. */
  readonly search?: string;
  /** A row's copy button, and what it says once it has copied. */
  readonly copy?: string;
  readonly copied?: string;
  /** The pencil that edits a value a click would open. */
  readonly edit?: string;
  /** A link's button in the form variant. */
  readonly open?: string;
  /** What a field with nothing in it says. */
  readonly empty?: string;
}

const defaultPropertyFieldLabels: PropertyFieldLabels = {
  saving: 'Saving…',
  createNamed: 'Create "{name}"',
  noOptions: 'No options',
  search: 'Search…',
  copy: 'Copy',
  copied: 'Copied',
  edit: 'Edit {label}',
  open: 'Open {label}',
  empty: 'Not set',
};

function fill(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(
    /\{(\w+)\}/gu,
    (whole, key: string) => values[key] ?? whole,
  );
}

const CARD = 'space-y-3 rounded-lg border bg-card p-4 text-card-foreground';

/** How a card draws its fields: each value in its control (`form`), or as text edited on a double-click (`inline`). */
export type PropertyCardVariant = 'form' | 'inline';

interface PropertyCardContextValue {
  readonly variant: PropertyCardVariant;
  readonly labels: PropertyFieldLabels;
}

const PropertyCardContext = createContext<PropertyCardContextValue>({
  variant: 'form',
  labels: defaultPropertyFieldLabels,
});

function useCard(labels?: PropertyFieldLabels): PropertyCardContextValue {
  const card = useContext(PropertyCardContext);
  return labels
    ? { variant: card.variant, labels: { ...card.labels, ...labels } }
    : card;
}

/** A card of the side column, titled, with a spinner while something saves. `variant` draws its fields. */
export function PropertyCard({
  title,
  busy = false,
  variant = 'form',
  framed = true,
  titleBadge,
  titleHidden = false,
  children,
  labels = defaultPropertyFieldLabels,
}: {
  readonly title: string;
  /** The title for assistive technology only, where what surrounds the card already says it (application addition). */
  readonly titleHidden?: boolean;
  /** A short mark beside the title, such as where an SLA stands (application addition). */
  readonly titleBadge?: ReactNode;
  readonly busy?: boolean;
  readonly variant?: PropertyCardVariant;
  /** Without a frame, the fields sit straight on the page, for a side column of one card (application addition). */
  readonly framed?: boolean;
  readonly children: ReactNode;
  readonly labels?: PropertyFieldLabels;
}): ReactElement {
  const merged = { ...defaultPropertyFieldLabels, ...labels };
  return (
    <PropertyCardContext.Provider value={{ variant, labels: merged }}>
      <section
        className={cn(
          framed ? CARD : 'space-y-3',
          variant === 'inline' && 'space-y-1',
        )}
        aria-label={title}
        data-slot='property-card'
        data-framed={framed ? undefined : 'false'}
        data-variant={variant}
      >
        <h2
          className={cn(
            // Application change: the card's title is muted; labels and values read in the foreground.
            'flex items-center gap-2 text-sm font-semibold text-muted-foreground',
            variant === 'inline' && 'pb-2',
            titleHidden && 'sr-only',
          )}
        >
          {title}
          {titleBadge}
          {busy ? (
            <Loader2Icon
              className='size-3.5 animate-spin text-muted-foreground'
              aria-label={merged.saving}
            />
          ) : null}
        </h2>
        {children}
      </section>
    </PropertyCardContext.Provider>
  );
}

/** The copy of the row a value sits in, for a value a click copies (application addition); none outside a copyable row. */
const RowCopyContext = createContext<(() => void) | null>(null);

// On an editable value's row the buttons take the row's shade, so they read as part of the value, not boxes on it.
// `top-px` on these buttons, a little above the row line's exact centre: the icons' weight sits low (a copy icon's front
// square is its lower right), so this is where they read as level with the text (application change).
const ROW_ACTION =
  'size-6 place-items-center rounded-md bg-card text-muted-foreground transition-colors hover:text-foreground group-has-[[data-inline-editable]]/row:bg-hover';

/**
 * A label and its value, one row of a card. `copyable` adds a button at the row's end, shown under the pointer, that
 * copies the value as it reads, or the `data-copy` a value carries (a link's whole address); it is not shown while the
 * value is empty or being edited, nor on a switch's row. An inline card's rows are copyable unless told otherwise
 * (application addition), and an editable value adds its pencil beside the copy button.
 */
export function PropertyRow({
  label,
  htmlFor,
  copyable: copyableProp,
  onCopy,
  children,
}: {
  readonly label: ReactNode;
  readonly htmlFor?: string;
  readonly copyable?: boolean;
  /** Told whether the copy button's copy succeeded, such as to confirm it in a toast. Optional. */
  readonly onCopy?: (copied: boolean) => void;
  readonly children: ReactNode;
}): ReactElement {
  const { variant, labels } = useCard();
  const copyable = copyableProp ?? variant === 'inline';
  const valueRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = (): void => {
    const element = valueRef.current;
    const value = (
      element?.querySelector('[data-copy]')?.getAttribute('data-copy') ??
      element?.innerText ??
      element?.textContent ??
      ''
    ).trim();
    if (!value) return;
    void copyText(value).then((success) => {
      setCopied(success);
      onCopy?.(success);
    });
  };
  const copyLabel = copied ? labels.copied : labels.copy;
  return (
    <div
      className={cn(
        'group/row grid grid-cols-[6rem_minmax(0,1fr)] gap-3 text-sm',
        variant === 'inline' ? 'items-start' : 'items-center',
      )}
    >
      {htmlFor ? (
        <label
          htmlFor={htmlFor}
          className={cn(
            'font-medium text-foreground',
            variant === 'inline' && 'py-1',
          )}
        >
          {label}
        </label>
      ) : (
        <span
          className={cn(
            'font-medium text-foreground',
            variant === 'inline' && 'py-1',
          )}
        >
          {label}
        </span>
      )}
      <div
        ref={valueRef}
        className='relative min-w-0'
        data-copyable={copyable ? '' : undefined}
      >
        <RowCopyContext.Provider value={copyable ? copy : null}>
          {children}
        </RowCopyContext.Provider>
        {copyable ? (
          <button
            type='button'
            aria-label={copyLabel}
            title={copyLabel}
            onClick={copy}
            className={cn(
              'absolute top-px right-0.5 hidden group-focus-within/row:grid group-hover/row:grid group-has-[[data-editing]]/row:hidden! group-has-[[data-placeholder]]/row:hidden! group-has-[[role=switch]]/row:hidden! group-has-[[data-no-copy]]/row:hidden!',
              ROW_ACTION,
              // Its check stays in sight a moment after a copy, wherever the pointer went, in the colour of success
              // (application change).
              copied &&
                'grid text-(--status-success) hover:text-(--status-success)',
            )}
          >
            {copied ? (
              <CheckIcon aria-hidden='true' className='size-3.5' />
            ) : (
              <CopyIcon aria-hidden='true' className='size-3.5' />
            )}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** A value's placeholder, or the card's word for empty: what an empty value shows, marked so a row does not offer to copy it. */
function Empty({
  placeholder,
}: {
  readonly placeholder?: string;
}): ReactElement {
  const { labels } = useCard();
  return (
    <span data-placeholder='' className='text-muted-foreground'>
      {placeholder ?? labels.empty}
    </span>
  );
}

/**
 * An inline card's value at rest: its text, shaded under the pointer while it may be edited, entering editing on a
 * double-click, Enter or F2. Not a button: a single click leaves its words selectable to copy.
 */
function InlineValue({
  id,
  label,
  editable,
  editOnClick = false,
  onCopy,
  onEdit,
  noCopy = false,
  className,
  children,
}: {
  readonly id?: string;
  readonly label?: string;
  readonly editable: boolean;
  /**
   * Application addition: a click copies the value, for one people copy more often than they change, such as a phone
   * number; the pencil, Enter or F2 edit it, not a double-click.
   */
  readonly onCopy?: () => void;
  /** Application addition: opens at one click, for a value people change as often as they read it, with no words to select. */
  readonly editOnClick?: boolean;
  readonly onEdit: () => void;
  /** A value its row does not offer to copy, such as an option's label (application addition). */
  readonly noCopy?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}): ReactElement {
  const card = useCard();
  return (
    <>
      <div
        id={id}
        role={editable ? 'button' : undefined}
        tabIndex={editable ? 0 : undefined}
        aria-label={editable ? label : undefined}
        data-inline-editable={editable ? '' : undefined}
        data-no-copy={noCopy ? '' : undefined}
        className={cn(
          '-mx-2 min-h-7 rounded-md px-2 py-1 break-words select-text',
          // Shaded with its whole row, so the row's pencil and copy buttons sit on the same shade.
          editable && 'transition-colors group-hover/row:bg-hover',
          onCopy
            ? 'cursor-pointer'
            : editable && (editOnClick ? 'cursor-pointer' : 'cursor-text'),
          className,
        )}
        onClick={onCopy ?? (editable && editOnClick ? onEdit : undefined)}
        onDoubleClick={
          editable && !editOnClick && !onCopy
            ? () => {
                // The double-click also selected a word; left alone, it would stay selected over the editor.
                window.getSelection()?.removeAllRanges();
                onEdit();
              }
            : undefined
        }
        onKeyDown={
          editable
            ? (event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === 'Enter' || event.key === 'F2') {
                  event.preventDefault();
                  onEdit();
                }
              }
            : undefined
        }
      >
        {children}
      </div>
      {/* The same as a double-click, for who looks for a button (application addition). */}
      {editable ? (
        <PencilButton
          label={fill(card.labels.edit ?? 'Edit {label}', {
            label: label ?? '',
          })}
          onClick={onEdit}
        />
      ) : null}
    </>
  );
}

/**
 * What a field's `onChange` may answer: nothing, or a promise of the save. A promise that resolves `false` means the
 * value was refused, and the field returns to editing with what was typed (application addition; the default, a
 * callback answering nothing, behaves as before).
 */
export type PropertyChangeResult = void | Promise<boolean | void>;

/**
 * A typed value's draft: saved on blur or Enter (Cmd/Ctrl+Enter in a multi-line one), Escape putting it back. `done`
 * runs after either, which an inline card uses to leave editing; `reopen` brings it back when a save is refused.
 */
function useDraft<T>(
  saved: string,
  parse: (text: string) => { valid: boolean; value: T },
  onChange: (value: T) => PropertyChangeResult,
  done?: () => void,
  reopen?: () => void,
): {
  readonly text: string;
  readonly valid: boolean;
  /** The last save of this draft was refused. */
  readonly rejected: boolean;
  readonly setText: (text: string) => void;
  readonly commit: () => void;
  readonly cancel: () => void;
} {
  const [draft, setDraft] = useState<string | null>(null);
  const [rejected, setRejected] = useState(false);
  const text = draft ?? saved;
  const parsed = parse(text);
  return {
    text,
    valid: parsed.valid,
    rejected,
    setText: setDraft,
    commit: () => {
      if (parsed.valid && text.trim() !== saved.trim()) {
        const result = onChange(parsed.value);
        if (result instanceof Promise) {
          // Keep the draft while the save runs, so a refusal brings back what was typed.
          done?.();
          void result.then(
            (accepted) => {
              if (accepted === false) {
                setRejected(true);
                reopen?.();
              } else {
                setDraft(null);
                setRejected(false);
              }
            },
            () => {
              setDraft(null);
              setRejected(false);
            },
          );
          return;
        }
      }
      setDraft(null);
      setRejected(false);
      done?.();
    },
    cancel: () => {
      setDraft(null);
      setRejected(false);
      done?.();
    },
  };
}

export interface PropertyOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
  /** A note beside the label, such as why it cannot be chosen. */
  readonly note?: string;
  /** Before the label, such as an agent's icon. */
  readonly icon?: ReactNode;
  /** Application addition: consecutive options with the same group are listed under it as a heading. */
  readonly group?: string;
}

const NONE = '__none__';

/**
 * A select over options; `noneLabel` adds an empty choice, and names it when chosen. `renderValue` draws the chosen one, such as
 * a status badge.
 */
export function PropertySelect({
  id,
  options,
  value,
  noneLabel,
  noneIcon,
  disabled,
  renderValue,
  onChange,
  openOnClick = false,
  'aria-label': ariaLabel,
}: {
  readonly id: string;
  readonly options: readonly PropertyOption[];
  readonly value: string | null;
  readonly noneLabel?: string;
  /** Application addition: before the empty choice's label, such as the mark the lists give nobody. */
  readonly noneIcon?: ReactNode;
  readonly disabled?: boolean;
  readonly renderValue?: (value: string) => ReactNode;
  readonly onChange: (value: string | null) => void;
  /** Application addition: inline, opens the list at one click rather than two. */
  readonly openOnClick?: boolean;
  /** The value's accessible name while an inline card shows it as text. */
  readonly 'aria-label'?: string;
}): ReactElement {
  const { variant } = useCard();
  const [editing, setEditing] = useState(false);
  const items: PropertyOption[] = [
    ...(noneLabel ? [{ value: NONE, label: noneLabel, icon: noneIcon }] : []),
    ...options,
  ];
  const selected = value ?? NONE;
  if (!items.some((item) => item.value === selected))
    items.push({ value: selected, label: selected });
  const show = (current: string): ReactNode => {
    const item = items.find((entry) => entry.value === current);
    if (current === NONE)
      return (
        <span data-placeholder='' className='text-muted-foreground'>
          {noneLabel}
        </span>
      );
    if (renderValue) return renderValue(current);
    return (
      <span className='flex min-w-0 items-center gap-2'>
        {item?.icon}
        <span className='truncate'>{item?.label ?? current}</span>
      </span>
    );
  };
  const inline = variant === 'inline';
  if (inline && !editing)
    return (
      <InlineValue
        id={id}
        label={ariaLabel}
        editable={!disabled}
        editOnClick={openOnClick}
        onEdit={() => setEditing(true)}
        noCopy
        // A badge is taller than a line of text: less padding keeps the row as tall as a text row, so its label lines
        // up with the value.
        className='flex items-center py-0.5'
      >
        {show(selected)}
      </InlineValue>
    );
  return (
    <Select
      items={items}
      value={selected}
      disabled={disabled}
      // Inline, the list opens as editing starts, and closing it ends editing.
      defaultOpen={inline}
      onOpenChange={(open) => {
        if (inline && !open) setEditing(false);
      }}
      onValueChange={(next: string | null) => {
        if (next === null || next === selected) return;
        onChange(next === NONE ? null : next);
      }}
    >
      <SelectTrigger
        id={id}
        size='sm'
        data-editing={inline ? '' : undefined}
        className='w-full'
      >
        <SelectValue className='min-w-0'>{show}</SelectValue>
      </SelectTrigger>
      <SelectContent className='w-auto max-w-[min(24rem,var(--available-width))] min-w-(--anchor-width)'>
        {groupOptions(items).map(({ group, options: grouped }) => (
          <SelectGroup key={group ?? grouped[0]?.value}>
            {group ? <SelectLabel>{group}</SelectLabel> : null}
            {grouped.map((item) => (
              <SelectItem
                key={item.value}
                value={item.value}
                disabled={item.disabled === true && item.value !== selected}
              >
                <span className='flex min-w-0 items-center gap-2'>
                  {item.icon ? (
                    <span className='flex shrink-0 text-muted-foreground [&_svg]:size-3.5'>
                      {item.icon}
                    </span>
                  ) : null}
                  <span className='truncate'>{item.label}</span>
                  {item.note ? (
                    <span className='shrink-0 text-xs text-muted-foreground'>
                      {item.note}
                    </span>
                  ) : null}
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Consecutive options sharing a `group`, in their order; options without one form groups without a heading. */
function groupOptions(
  items: readonly PropertyOption[],
): { group: string | undefined; options: PropertyOption[] }[] {
  const groups: { group: string | undefined; options: PropertyOption[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last.group === item.group) last.options.push(item);
    else groups.push({ group: item.group, options: [item] });
  }
  return groups;
}

const CREATE = '\u0000create:';

/**
 * Chips over options, as tall as the other fields while they fit one line; with `onCreate`, typing a new name offers
 * to create it and selects the id it answers. `action` sits inside the field at its end, such as a button that
 * recolours the chosen items.
 */
export function PropertyMultiSelect({
  id,
  options,
  value,
  disabled,
  placeholder,
  onCreate,
  onChange,
  action,
  labels = defaultPropertyFieldLabels,
  plain = false,
  'aria-label': ariaLabel,
}: {
  readonly id: string;
  readonly options: readonly (PropertyOption & {
    readonly render?: ReactNode;
  })[];
  /** An inline card shows the values' `render` as they are, without a chip behind each (application addition). */
  readonly plain?: boolean;
  readonly value: readonly string[];
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly onCreate?: (name: string) => Promise<string | undefined>;
  readonly onChange: (value: string[]) => void;
  readonly action?: ReactNode;
  readonly labels?: PropertyFieldLabels;
  readonly 'aria-label'?: string;
}): ReactElement {
  const { variant } = useCard();
  const [editing, setEditing] = useState(false);
  const anchor = useComboboxAnchor();
  const [input, setInput] = useState('');
  const [creating, setCreating] = useState(false);
  const byValue = new Map(options.map((option) => [option.value, option]));
  const typed = input.trim();
  const canCreate =
    onCreate !== undefined &&
    typed !== '' &&
    !options.some(
      (option) => option.label.toLowerCase() === typed.toLowerCase(),
    );
  const items = [
    ...options.map((option) => option.value),
    ...(canCreate ? [CREATE + typed] : []),
  ];
  const labelOf = (item: string): string =>
    item.startsWith(CREATE)
      ? fill(labels.createNamed, { name: item.slice(CREATE.length) })
      : (byValue.get(item)?.label ?? item);
  const change = async (next: string[]): Promise<void> => {
    const created = next.find((item) => item.startsWith(CREATE));
    const kept = next.filter((item) => !item.startsWith(CREATE));
    if (!created || !onCreate) {
      onChange(kept);
      return;
    }
    setCreating(true);
    try {
      const newId = await onCreate(created.slice(CREATE.length));
      onChange(newId ? [...kept, newId] : kept);
      setInput('');
    } finally {
      setCreating(false);
    }
  };
  const inline = variant === 'inline';
  if (inline && !editing)
    return (
      <InlineValue
        id={id}
        label={ariaLabel}
        editable={!disabled}
        onEdit={() => setEditing(true)}
        className={cn(
          'flex flex-wrap items-center',
          plain ? 'gap-x-2.5 gap-y-1' : 'gap-1',
        )}
      >
        {value.length === 0 ? (
          <Empty placeholder={placeholder} />
        ) : (
          value.map((item) => (
            <span
              key={item}
              className={
                plain
                  ? 'inline-flex h-5 min-w-0 items-center'
                  : 'inline-flex h-5 items-center rounded-sm bg-muted px-1.5 text-xs font-medium'
              }
            >
              {byValue.get(item)?.render ?? labelOf(item)}
            </span>
          ))
        )}
      </InlineValue>
    );
  return (
    <Combobox
      multiple
      autoHighlight
      items={items}
      value={[...value]}
      disabled={disabled || creating}
      itemToStringLabel={labelOf}
      inputValue={input}
      onInputValueChange={setInput}
      // Escape with the options closed would clear every chosen value (Base UI's default); it only leaves the field
      // here, so a stray key never empties it (application addition).
      onValueChange={(next: string[], details) => {
        if (details.reason === 'escape-key') return;
        void change(next);
      }}
      // Inline, the options open as editing starts, and closing them ends editing.
      defaultOpen={inline}
      onOpenChange={(open) => {
        if (inline && !open && !creating) setEditing(false);
      }}
    >
      <ComboboxChips
        ref={anchor}
        data-editing={inline ? '' : undefined}
        className={cn('relative min-h-7 py-0.5', action ? 'pr-7' : undefined)}
      >
        <ComboboxValue>
          {value.map((item) => (
            <ComboboxChip key={item}>
              {byValue.get(item)?.render ?? labelOf(item)}
            </ComboboxChip>
          ))}
        </ComboboxValue>
        <ComboboxChipsInput
          id={id}
          autoFocus={inline}
          aria-label={ariaLabel}
          className='min-w-16'
          // Typing narrows the options: said beside the chips too, or the field looks as if it only takes a click.
          placeholder={
            value.length === 0 && placeholder ? placeholder : labels.search
          }
        />
        {action ? (
          // Its own control: pressing it neither focuses the search nor opens the options.
          <span
            className='absolute top-px right-0.5 flex items-center'
            onPointerDown={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          >
            {action}
          </span>
        ) : null}
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>{labels.noOptions}</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem
              key={item}
              value={item}
              disabled={byValue.get(item)?.disabled}
            >
              {byValue.get(item)?.render ?? labelOf(item)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

function fromDateOnly(value: string | null): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : undefined;
}

function toDateOnly(date: Date | undefined): string | null {
  if (!date) return null;
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * A calendar date (`YYYY-MM-DD`) with a clear button: the shadcn Date Picker composition, a `Button` that opens a
 * `Calendar` in a `Popover`.
 */
export function PropertyDate({
  id,
  value,
  disabled,
  clearLabel,
  dateLocale,
  onChange,
  'aria-label': ariaLabel,
}: {
  readonly id: string;
  readonly value: string | null;
  readonly disabled?: boolean;
  readonly clearLabel: string;
  /** A `date-fns` locale for the trigger and the calendar. */
  readonly dateLocale?: Locale;
  readonly onChange: (value: string | null) => void;
  /** The value's accessible name while an inline card shows it as text. */
  readonly 'aria-label'?: string;
}): ReactElement {
  const { variant, labels } = useCard();
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const selected = fromDateOnly(value);
  const inline = variant === 'inline';
  const text = selected ? format(selected, 'PP', { locale: dateLocale }) : null;
  if (inline && !editing)
    return (
      <InlineValue
        id={id}
        label={ariaLabel}
        editable={!disabled}
        onEdit={() => {
          setEditing(true);
          setOpen(true);
        }}
      >
        {text ?? <Empty />}
      </InlineValue>
    );
  return (
    <div
      className='flex w-full min-w-0 items-center gap-1'
      data-editing={inline ? '' : undefined}
    >
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (inline && !next) setEditing(false);
        }}
      >
        <PopoverTrigger
          render={
            <Button
              id={id}
              variant='outline'
              disabled={disabled}
              data-empty={!selected}
              className='h-7 min-w-0 flex-1 justify-start px-2.5 text-left text-sm font-normal data-[empty=true]:text-muted-foreground'
            />
          }
        >
          <CalendarIcon data-icon='inline-start' />
          {text ? (
            <span className='truncate'>{text}</span>
          ) : (
            <span>{labels.empty}</span>
          )}
        </PopoverTrigger>
        <PopoverContent className='w-auto p-0' align='start'>
          <Calendar
            mode='single'
            locale={dateLocale}
            selected={selected}
            defaultMonth={selected}
            onSelect={(date) => {
              onChange(toDateOnly(date));
              setOpen(false);
              if (inline) setEditing(false);
            }}
          />
          {inline && value ? (
            // Inline, a click beside the calendar ends editing, so clearing is offered under it.
            <div className='border-t p-2'>
              <Button
                variant='ghost'
                size='sm'
                className='w-full'
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                  setEditing(false);
                }}
              >
                <XIcon data-icon='inline-start' />
                {clearLabel}
              </Button>
            </div>
          ) : null}
        </PopoverContent>
      </Popover>
      {!inline && value ? (
        <Button
          variant='ghost'
          size='icon-xs'
          className='shrink-0'
          aria-label={clearLabel}
          disabled={disabled}
          onClick={() => onChange(null)}
        >
          <XIcon />
        </Button>
      ) : null}
    </div>
  );
}

/** A whole number from 0 to `max`, or empty; saved on blur or Enter, anything else goes back. */
export function PropertyNumber({
  id,
  value,
  max,
  disabled,
  placeholder,
  invalidText,
  onChange,
  'aria-label': ariaLabel,
}: {
  readonly id: string;
  readonly value: number | null;
  readonly max: number;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly invalidText?: string;
  readonly onChange: (value: number | null) => void;
  /** The value's accessible name while an inline card shows it as text. */
  readonly 'aria-label'?: string;
}): ReactElement {
  const { variant } = useCard();
  const [editing, setEditing] = useState(false);
  const inline = variant === 'inline';
  const draft = useDraft(
    value === null ? '' : String(value),
    (text) => {
      const trimmed = text.trim();
      return {
        valid:
          trimmed === '' ||
          (/^\d{1,6}$/u.test(trimmed) && Number(trimmed) <= max),
        value: trimmed === '' ? null : Number(trimmed),
      };
    },
    onChange,
    inline ? () => setEditing(false) : undefined,
  );
  if (inline && !editing)
    return (
      <InlineValue
        id={id}
        label={ariaLabel}
        editable={!disabled}
        onEdit={() => setEditing(true)}
        className='tabular-nums'
      >
        {value === null ? <Empty placeholder={placeholder} /> : value}
      </InlineValue>
    );
  return (
    <Input
      id={id}
      inputMode='numeric'
      autoFocus={inline}
      value={draft.text}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-invalid={draft.valid ? undefined : true}
      title={draft.valid ? undefined : invalidText}
      data-editing={inline ? '' : undefined}
      className={inline ? 'h-7' : 'h-8'}
      onChange={(event) => draft.setText(event.target.value)}
      onBlur={draft.commit}
      onKeyDown={(event) => {
        if (composing(event)) return;
        if (event.key === 'Enter') draft.commit();
        if (event.key === 'Escape') draft.cancel();
      }}
    />
  );
}

// Enter and Escape that an input method uses to choose or dismiss a candidate (Chinese pinyin, Japanese kana) belong
// to the composition, not to the editor: they neither save half-typed text nor throw the edit away.
function composing(event: React.KeyboardEvent): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

/** A line of text, or empty; saved on blur or Enter, Escape putting it back. */
export function PropertyText({
  id,
  value,
  disabled,
  placeholder,
  error,
  onChange,
  multiline = false,
  maxLength,
  counter,
  copyOnClick = false,
  'aria-label': ariaLabel,
}: {
  readonly id: string;
  readonly value: string | null;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  /** Why the last save was refused, shown under the value while it stays in editing. Optional. */
  readonly error?: string;
  readonly onChange: (value: string | null) => PropertyChangeResult;
  /**
   * Application addition: in a copyable row, an inline card's value at rest copies with a click, as its row's copy
   * button does, whose check and the row's `onCopy` confirm it; the pencil, Enter or F2 edit it.
   */
  readonly copyOnClick?: boolean;
  /**
   * Edited in a box that grows with the text, wrapping a long value in a narrow column instead of scrolling it out of
   * sight; Enter still saves, as the value is one line (application addition).
   */
  readonly multiline?: boolean;
  /** The most characters the value may have; typing stops there (application addition). */
  readonly maxLength?: number;
  /**
   * How much of a limit the text being edited uses, under it the whole time it is edited, in place of the count that
   * shows near `maxLength` (application addition).
   */
  readonly counter?: (text: string) => ReactNode;
  /** The value's accessible name while an inline card shows it as text. */
  readonly 'aria-label'?: string;
}): ReactElement {
  const { variant } = useCard();
  const rowCopy = useContext(RowCopyContext);
  const [editing, setEditing] = useState(false);
  const inline = variant === 'inline';
  const draft = useDraft(
    value ?? '',
    (text) => ({ valid: true, value: text.trim() === '' ? null : text.trim() }),
    onChange,
    inline ? () => setEditing(false) : undefined,
    inline ? () => setEditing(true) : undefined,
  );
  if (inline && !editing)
    return (
      <InlineValue
        id={id}
        label={ariaLabel}
        editable={!disabled}
        onCopy={copyOnClick && value && rowCopy ? rowCopy : undefined}
        onEdit={() => setEditing(true)}
      >
        {value ? value : <Empty placeholder={placeholder} />}
      </InlineValue>
    );
  if (multiline)
    return (
      <>
        <Textarea
          id={id}
          autoFocus={inline}
          rows={1}
          maxLength={maxLength}
          value={draft.text}
          disabled={disabled}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-invalid={draft.rejected || undefined}
          aria-describedby={draft.rejected && error ? `${id}-error` : undefined}
          data-editing={inline ? '' : undefined}
          className='field-sizing-content min-h-7 resize-none py-1'
          onFocus={(event) =>
            // At the end of the text, as an input opens.
            event.currentTarget.setSelectionRange(
              event.currentTarget.value.length,
              event.currentTarget.value.length,
            )
          }
          onChange={(event) =>
            draft.setText(event.target.value.replace(/\n/gu, ' '))
          }
          onBlur={draft.commit}
          onKeyDown={(event) => {
            if (composing(event)) return;
            if (event.key === 'Enter') {
              event.preventDefault();
              draft.commit();
            }
            if (event.key === 'Escape') draft.cancel();
          }}
        />
        <RefusedSave id={id} shown={draft.rejected} error={error} />
        {counter ? (
          <p className='mt-1 text-right'>{counter(draft.text)}</p>
        ) : (
          <LengthCount length={draft.text.length} max={maxLength} />
        )}
      </>
    );
  return (
    <>
      <Input
        id={id}
        autoFocus={inline}
        maxLength={maxLength}
        value={draft.text}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={draft.rejected || undefined}
        aria-describedby={draft.rejected && error ? `${id}-error` : undefined}
        data-editing={inline ? '' : undefined}
        className={inline ? 'h-7' : 'h-8'}
        onChange={(event) => draft.setText(event.target.value)}
        onBlur={draft.commit}
        onKeyDown={(event) => {
          if (composing(event)) return;
          if (event.key === 'Enter') draft.commit();
          if (event.key === 'Escape') draft.cancel();
        }}
      />
      <RefusedSave id={id} shown={draft.rejected} error={error} />
      {counter ? (
        <p className='mt-1 text-right'>{counter(draft.text)}</p>
      ) : (
        <LengthCount length={draft.text.length} max={maxLength} />
      )}
    </>
  );
}

/**
 * How long a capped value is, under it while it nears the cap: typing stops at the cap without a word, so the count
 * says why (application addition).
 */
function LengthCount({
  length,
  max,
}: {
  readonly length: number;
  readonly max: number | undefined;
}): ReactElement | null {
  // Only once the text reaches its cap, which it cannot pass, as every counter shows only past its limit.
  if (max === undefined || length < max) return null;
  return (
    <p
      aria-live='polite'
      className={cn(
        'mt-1 text-right text-xs tabular-nums',
        length >= max ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      {/* Spaced, as every slash between words or numbers is (application change). */}
      {length} / {max}
    </p>
  );
}

/** Why a save was refused, under the value being edited again (application addition). */
function RefusedSave({
  id,
  shown,
  error,
}: {
  readonly id: string;
  readonly shown: boolean;
  readonly error?: string;
}): ReactElement | null {
  if (!shown || !error) return null;
  return (
    <p
      id={`${id}-error`}
      role='alert'
      className='mt-1 text-xs text-destructive'
    >
      {error}
    </p>
  );
}

/**
 * A long text, or empty: a description, an introduction, an address. The form variant edits it in a textarea. An
 * inline card shows three lines that fade out while there is more; a click opens a pop-up beside the column, wide
 * enough to read the whole text and to edit it there with a double-click (straight into the editor while it is
 * empty), so the column never grows. Leaving the pop-up saves the edit, Cmd/Ctrl+Enter saves at once, and Escape
 * leaves the text as it was.
 */
export function PropertyLongText({
  id,
  label,
  value,
  disabled,
  placeholder,
  maxLength,
  onChange,
}: {
  readonly id: string;
  /** What the text is, such as "Introduction": its pop-up's heading and its editor's accessible name. */
  readonly label: string;
  readonly value: string | null;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  /** The longest text the editor accepts, so a save is not refused for its length. Optional. */
  readonly maxLength?: number;
  readonly onChange: (value: string | null) => void;
}): ReactElement {
  const card = useCard();
  const { variant } = card;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const editable = !disabled;
  const blank = !value?.trim();
  const edit = (): void => {
    setDraft(value ?? '');
    setEditing(true);
  };
  const save = (): void => {
    const next = draft.trim() === '' ? null : draft;
    if (next !== value) onChange(next);
    setEditing(false);
  };
  if (variant === 'form')
    return (
      <FormLongText
        id={id}
        label={label}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={onChange}
      />
    );
  if (blank && !editable)
    return (
      <div className='-mx-2 px-2 py-1'>
        <Empty placeholder={placeholder} />
      </div>
    );
  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next, details) => {
          if (next) {
            setOpen(true);
            if (blank) edit();
            return;
          }
          // Escape leaves the text as it was; any other way out saves it.
          if (editing && details.reason !== 'escape-key') save();
          setEditing(false);
          setOpen(false);
        }}
      >
        <PopoverTrigger
          id={id}
          nativeButton={false}
          aria-label={label}
          render={<div />}
          className='-mx-2 block cursor-pointer rounded-md px-2 py-1 text-left transition-colors hover:bg-hover'
        >
          {blank ? (
            <Empty placeholder={placeholder} />
          ) : (
            <FadingText>{value}</FadingText>
          )}
        </PopoverTrigger>
        {/* Beside the column, toward the page's middle; a very long text scrolls inside. */}
        <PopoverContent
          side='left'
          align='start'
          sideOffset={8}
          initialFocus={blank ? editorRef : true}
          className='max-h-[min(36rem,70vh)] w-[28rem] max-w-[calc(100vw-2rem)] gap-2 overflow-y-auto p-4'
        >
          <span className='truncate text-xs font-medium text-muted-foreground'>
            {label}
          </span>
          {editing ? (
            <Textarea
              maxLength={maxLength}
              ref={editorRef}
              aria-label={label}
              autoFocus
              rows={10}
              value={draft}
              data-editing=''
              className='max-h-[50vh] text-sm leading-relaxed'
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (composing(event)) return;
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  save();
                }
              }}
            />
          ) : (
            // A double-click edits it, as it does every other value.
            <div
              className={cn(
                'text-sm leading-relaxed break-words whitespace-pre-line',
                editable && 'cursor-text',
              )}
              onDoubleClick={
                editable
                  ? () => {
                      window.getSelection()?.removeAllRanges();
                      edit();
                    }
                  : undefined
              }
            >
              {value}
            </div>
          )}
        </PopoverContent>
      </Popover>
      {/* The row's pencil, as every other editable value has, opening the text straight into editing (application
        addition). */}
      {editable ? (
        <PencilButton
          label={fill(card.labels.edit ?? 'Edit {label}', { label })}
          onClick={() => {
            setOpen(true);
            edit();
          }}
        />
      ) : null}
    </>
  );
}

/** The form variant's long text: a textarea saved on blur or Cmd/Ctrl+Enter, Escape putting it back. */
function FormLongText({
  id,
  label,
  value,
  disabled,
  placeholder,
  maxLength,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string | null;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly maxLength?: number | undefined;
  readonly onChange: (value: string | null) => void;
}): ReactElement {
  const draft = useDraft(
    value ?? '',
    (text) => ({ valid: true, value: text.trim() === '' ? null : text }),
    onChange,
  );
  return (
    <Textarea
      maxLength={maxLength}
      id={id}
      value={draft.text}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={label}
      className='max-h-40 min-h-20 text-sm'
      onChange={(event) => draft.setText(event.target.value)}
      onBlur={draft.commit}
      onKeyDown={(event) => {
        if (composing(event)) return;
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey))
          draft.commit();
        if (event.key === 'Escape') draft.cancel();
      }}
    />
  );
}

/**
 * A value's pencil, shown under the pointer at the end of its row, left of the copy button. Exported for a value with an
 * editor of its own, such as a date and time in one popover (application addition).
 */
export function PencilButton({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}): ReactElement {
  return (
    <button
      type='button'
      aria-label={label}
      title={label}
      onClick={onClick}
      onDoubleClick={(event) => event.stopPropagation()}
      className={cn(
        'absolute top-px right-0.5 hidden group-focus-within/row:grid group-hover/row:grid group-has-[[data-editing]]/row:hidden! group-has-[[data-copyable]]/row:right-7.5 group-has-[[data-placeholder]]/row:right-0.5 group-has-[[data-no-copy]]/row:right-0.5',
        ROW_ACTION,
      )}
    >
      <PencilLineIcon aria-hidden='true' className='size-3.5' />
    </button>
  );
}

// A website as its host without "www." (application change): the part that tells sites apart.
function hostOf(url: string): string {
  try {
    return new URL(hrefOf(url)).host.replace(/^www\./iu, '') || url;
  } catch {
    return url;
  }
}

function hrefOf(url: string): string {
  return /^[a-z][a-z\d+.-]*:/iu.test(url) ? url : `https://${url}`;
}

/**
 * A link, such as a website, or empty. The form variant edits its address in an input, with a button that opens it;
 * an inline card shows its host as a chip that opens it in a new tab, and edits it from the pencil shown on hover,
 * Enter / F2, or a double-click beside the chip, since a click opens it. A row copies its whole address.
 */
export function PropertyLink({
  id,
  label,
  value,
  disabled,
  placeholder,
  error,
  onChange,
  labels,
  display = hostOf,
}: {
  readonly id: string;
  /** What the link is, such as "Website": the accessible name of its chip and its buttons. */
  readonly label: string;
  readonly value: string | null;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  /** Why the last save was refused, shown under the value while it stays in editing. Optional. */
  readonly error?: string;
  readonly onChange: (value: string | null) => PropertyChangeResult;
  readonly labels?: PropertyFieldLabels;
  /** What the chip says for the address; its host by default (application addition: a LinkedIn page's path). */
  readonly display?: (value: string) => string;
}): ReactElement {
  const card = useCard(labels);
  const [editing, setEditing] = useState(false);
  const inline = card.variant === 'inline';
  const draft = useDraft(
    value ?? '',
    (text) => ({ valid: true, value: text.trim() === '' ? null : text.trim() }),
    onChange,
    inline ? () => setEditing(false) : undefined,
    inline ? () => setEditing(true) : undefined,
  );
  const openLabel = fill(card.labels.open ?? 'Open {label}', { label });
  if (inline && !editing) {
    const editable = !disabled;
    return (
      <div className='relative'>
        <InlineValue
          id={id}
          label={label}
          editable={editable}
          onEdit={() => setEditing(true)}
          className='flex items-center'
        >
          {value ? (
            <a
              href={hrefOf(value)}
              target='_blank'
              rel='noopener noreferrer'
              title={value}
              data-copy={value}
              aria-label={`${label}: ${openLabel}`}
              // A double-click on the chip opens the link once, not the editor.
              onDoubleClick={(event) => event.stopPropagation()}
              className='-my-0.5 inline-flex min-w-0 items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-foreground transition-colors hover:bg-hover'
            >
              <span className='min-w-0 truncate'>{display(value)}</span>
              <ExternalLinkIcon
                aria-hidden='true'
                className='size-3 shrink-0 text-muted-foreground'
              />
            </a>
          ) : (
            <Empty placeholder={placeholder} />
          )}
        </InlineValue>
      </div>
    );
  }
  return (
    <>
      <div
        className='flex w-full min-w-0 items-center gap-1'
        data-editing={inline ? '' : undefined}
      >
        <Input
          id={id}
          type='url'
          autoFocus={inline}
          value={draft.text}
          disabled={disabled}
          placeholder={placeholder}
          aria-label={label}
          aria-invalid={draft.rejected || undefined}
          aria-describedby={draft.rejected && error ? `${id}-error` : undefined}
          data-copy={value ?? undefined}
          className={cn('min-w-0 flex-1', inline ? 'h-7' : 'h-8')}
          onChange={(event) => draft.setText(event.target.value)}
          onBlur={draft.commit}
          onKeyDown={(event) => {
            if (composing(event)) return;
            if (event.key === 'Enter') draft.commit();
            if (event.key === 'Escape') draft.cancel();
          }}
        />
        {!inline && value ? (
          // A link drawn as a button: it opens the address, so it is announced as a link.
          <a
            href={hrefOf(value)}
            target='_blank'
            rel='noopener noreferrer'
            aria-label={openLabel}
            title={openLabel}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'icon-xs' }),
              'shrink-0',
            )}
          >
            <ExternalLinkIcon />
          </a>
        ) : null}
      </div>
      <RefusedSave id={id} shown={draft.rejected} error={error} />
    </>
  );
}

/** An agent's icon, for options of a kind other than a person. */
export function AgentIcon(): ReactElement {
  return <BotIcon aria-hidden='true' />;
}

export interface AvatarPerson {
  readonly id: string;
  readonly name: string;
  /** Their picture; without one the avatar shows their initials in their own colour. */
  readonly avatar?: string | null;
  /** Shown after the name in the tooltip, such as why they follow or their role. */
  readonly detail?: string;
}

/** Up to `max` people as a shadcn AvatarGroup, each named in a tooltip, then an AvatarGroupCount "+N". */
export function PeopleAvatars({
  people,
  label,
  max = 5,
}: {
  readonly people: readonly AvatarPerson[];
  /** The group's accessible name, such as "3 followers". */
  readonly label: string;
  readonly max?: number;
}): ReactElement {
  const shown = people.slice(0, max);
  return (
    <AvatarGroup
      role='group'
      aria-label={label}
      className='*:data-[slot=avatar]:ring-card'
    >
      {shown.map((person) => (
        <Tooltip key={person.id}>
          <TooltipTrigger
            render={
              <Avatar size='sm' className='@container'>
                {person.avatar ? (
                  <AvatarImage src={person.avatar} alt='' />
                ) : null}
                <AvatarFallback
                  className={cn(
                    'whitespace-nowrap font-medium',
                    avatarTextSize(avatarInitials(person.name)),
                    avatarTone(person.id),
                  )}
                >
                  {avatarInitials(person.name)}
                </AvatarFallback>
              </Avatar>
            }
          />
          <TooltipContent>
            {person.detail ? `${person.name} · ${person.detail}` : person.name}
          </TooltipContent>
        </Tooltip>
      ))}
      {people.length > shown.length ? (
        <AvatarGroupCount className='text-xs ring-card'>
          +{people.length - shown.length}
        </AvatarGroupCount>
      ) : null}
    </AvatarGroup>
  );
}

/**
 * A person or agent with the name, for a property's chosen value. An agent shows its bot icon and a person their
 * picture when they have one; a person without a picture shows the name alone, since initials beside it say nothing
 * more.
 */
export function PersonValue({
  name,
  avatar,
  agent = false,
}: {
  readonly name: string;
  /** The person's picture. */
  readonly avatar?: string | null;
  readonly agent?: boolean;
}): ReactElement {
  if (!agent && !avatar) return <span className='truncate'>{name}</span>;
  return (
    <span className='inline-flex min-w-0 items-center gap-1.5'>
      <Avatar
        size='sm'
        aria-hidden
        className={cn('size-4', agent && 'rounded-md after:rounded-md')}
      >
        {agent || !avatar ? null : <AvatarImage src={avatar} alt='' />}
        <AvatarFallback
          className={cn('[&_svg]:size-2.5', agent && 'rounded-md')}
        >
          {agent ? <BotIcon /> : null}
        </AvatarFallback>
      </Avatar>
      <span className='truncate'>{name}</span>
    </span>
  );
}
