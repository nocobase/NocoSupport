import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, PencilLineIcon } from 'lucide-react';
import {
  type ReactElement,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';

import { TagDot } from '../badges.js';
import { useTagColorLabel } from './color-label.js';
import {
  isPresetTagColor,
  TAG_COLORS,
  type TagColor,
} from '../tickets/types.js';

/**
 * A table cell's text, edited where it stands: a click (or Enter) opens an input, Enter or leaving it saves, Escape puts
 * it back. `onSave` answers an error to show under the input, which stays open with what was typed; nothing when saved.
 * Without permission it reads as plain text.
 */
export function InlineTextCell({
  value,
  label,
  editable,
  placeholder,
  numeric = false,
  className,
  width,
  onSave,
}: {
  readonly value: string;
  /** The column, for the input's accessible name. */
  readonly label: string;
  readonly editable: boolean;
  readonly placeholder?: string;
  readonly numeric?: boolean;
  readonly className?: string;
  /**
   * The cell's fixed width, shared by the text and the input, so opening it does not reflow the table's columns.
   */
  readonly width: string;
  readonly onSave: (next: string) => Promise<string | undefined>;
}): ReactElement {
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const leavingRef = useRef(false);
  const editing = draft !== undefined;

  const show = (
    <span
      className={cn(
        'block truncate',
        !value && 'text-muted-foreground',
        className,
      )}
    >
      {value || (editable ? (placeholder ?? '—') : '—')}
    </span>
  );
  if (!editable) return <span className={cn('block', width)}>{show}</span>;
  if (!editing)
    return (
      <button
        type='button'
        aria-label={label}
        className={cn(
          'group/cell -mx-2 flex min-w-0 cursor-text items-center gap-1 rounded-md px-2 py-1 text-left transition-colors hover:bg-hover focus-visible:bg-hover',
          width,
        )}
        onClick={() => {
          setDraft(value);
          setError(undefined);
        }}
      >
        <span className='min-w-0 flex-1'>{show}</span>
        {/* The cue that a click edits it, as the detail cards' rows show it. */}
        <PencilLineIcon
          aria-hidden='true'
          className='size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100'
        />
      </button>
    );

  async function commit(): Promise<void> {
    if (draft === undefined || saving) return;
    if (draft.trim() === value.trim()) {
      setDraft(undefined);
      return;
    }
    setSaving(true);
    const failure = await onSave(draft.trim());
    setSaving(false);
    if (failure) setError(failure);
    else setDraft(undefined);
  }

  return (
    <div className={cn('-mx-2 flex min-w-0 flex-col gap-1', width)}>
      {/* The input takes the text's exact place: its padding is the text's, the spinner sits over its end. */}
      <div className='relative'>
        <Input
          autoFocus
          aria-label={label}
          aria-invalid={error ? true : undefined}
          inputMode={numeric ? 'numeric' : undefined}
          className={cn('h-7 w-full px-2 py-0', numeric && 'text-right')}
          value={draft}
          placeholder={placeholder}
          disabled={saving}
          // The whole value selected as it opens, so typing replaces it and an arrow key keeps it.
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            setDraft(event.target.value);
            setError(undefined);
          }}
          onBlur={() => {
            if (leavingRef.current) {
              leavingRef.current = false;
              return;
            }
            void commit();
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Enter') {
              event.preventDefault();
              void commit();
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              leavingRef.current = true;
              setDraft(undefined);
              setError(undefined);
            }
          }}
        />
        {saving ? (
          <Spinner className='absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-muted-foreground' />
        ) : null}
      </div>
      {error ? (
        <p role='alert' className='text-xs text-destructive'>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A CSS colour as `#RRGGBB`, as the browser paints it (a theme token resolves to the current theme's colour). */
function toHex(css: string): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = css;
  context.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((part) => part.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** A theme switch changes the root's class or data-theme, and with it what a preset resolves to. */
function subscribeTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'style'],
  });
  return () => observer.disconnect();
}

/** A preset's code as the current theme paints it. */
function presetHex(color: string): string | null {
  const token = getComputedStyle(document.documentElement)
    .getPropertyValue(`--tag-${color}`)
    .trim();
  return token ? toHex(token) : null;
}

/**
 * A tag colour's code, beside its dot in the list: a colour of one's own as written, a preset as the theme paints it
 * now (presets follow light and dark, so their code follows the theme too).
 */
export function TagColorCode({
  color,
}: {
  readonly color: TagColor;
}): ReactElement {
  const preset = useSyncExternalStore(subscribeTheme, () =>
    isPresetTagColor(color) ? presetHex(color) : null,
  );
  const code = isPresetTagColor(color) ? preset : color.toUpperCase();
  // The table's own text size and colour, inside the picker's small button too.
  return <span className='text-sm text-foreground'>{code ?? '—'}</span>;
}

// The tag list shows a colour as a square swatch; elsewhere (a ticket's tags) it stays a dot.
const SWATCH = 'size-3 rounded-[3px]';

const HEX = /^#[0-9a-f]{6}$/iu;

/**
 * A tag's colour as its dot. Who may edit picks a preset (a theme colour that follows light and dark), saved as soon
 * as it is picked, or a colour of their own: the browser's colour picker or a `#rrggbb` code, saved with Apply.
 */
export function TagColorPicker({
  color,
  label,
  editable,
  withCode = false,
  onChange,
}: {
  readonly color: TagColor;
  readonly label: string;
  readonly editable: boolean;
  /** The colour's code beside the swatch, both opening the picker (the list's colour column). */
  readonly withCode?: boolean;
  readonly onChange: (color: TagColor) => void;
}): ReactElement {
  const { t } = useTranslation();
  const colorLabel = useTagColorLabel();
  const shown = (
    <>
      <TagDot color={color} className={SWATCH} />
      {withCode ? <TagColorCode color={color} /> : null}
    </>
  );
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const valid = HEX.test(custom.trim());
  if (!editable)
    return withCode ? (
      <span className='flex items-center gap-1.5 whitespace-nowrap'>
        {shown}
      </span>
    ) : (
      <TagDot color={color} className={SWATCH} />
    );
  const pick = (next: TagColor): void => {
    setOpen(false);
    if (next !== color) onChange(next);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setCustom(isPresetTagColor(color) ? '' : color);
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant='ghost'
            size={withCode ? 'xs' : 'icon-xs'}
            className={
              withCode ? '-mx-1.5 gap-1.5 px-1.5 font-normal' : undefined
            }
            aria-label={`${label}: ${colorLabel(color)}`}
          />
        }
      >
        {shown}
      </PopoverTrigger>
      <PopoverContent align='start' className='w-auto gap-2 p-1'>
        <div
          role='group'
          aria-label={label}
          className='grid grid-cols-3 gap-0.5'
        >
          {TAG_COLORS.map((option) => (
            <Button
              key={option}
              variant='ghost'
              size='sm'
              aria-pressed={option === color}
              className='justify-start gap-2 font-normal'
              onClick={() => pick(option)}
            >
              <TagDot color={option} className={SWATCH} />
              {t(`tags.colors.${option}`)}
              {option === color ? (
                <CheckIcon className='ml-auto size-3.5' />
              ) : null}
            </Button>
          ))}
        </div>
        {/* A colour of one's own: the browser's picker fills the code, which Apply (or Enter) saves. */}
        <form
          className='flex items-center gap-1.5 border-t px-1 pt-2 pb-1'
          onSubmit={(event) => {
            event.preventDefault();
            if (valid) pick(custom.trim().toLowerCase() as TagColor);
          }}
        >
          <input
            type='color'
            aria-label={t('tags.customColor.picker')}
            className='size-7 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5'
            value={valid ? custom.trim() : '#888888'}
            onChange={(event) => setCustom(event.target.value)}
          />
          <Input
            aria-label={t('tags.customColor.code')}
            placeholder='#3B82F6'
            className='h-7 w-28 font-mono text-xs'
            value={custom}
            onChange={(event) => setCustom(event.target.value)}
          />
          <Button type='submit' size='sm' variant='outline' disabled={!valid}>
            {t('tags.customColor.apply')}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
