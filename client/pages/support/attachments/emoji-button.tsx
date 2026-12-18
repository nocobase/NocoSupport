import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { SmileIcon } from 'lucide-react';
import { type ReactElement, useEffect, useMemo, useState } from 'react';

import { RICH_TEXT_TOOL_CLASS } from '#components/rich-text-fullscreen';
import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';

// What a support conversation says most, first in the picker. The characters themselves, so nothing is stored but the
// text.
const COMMON = [
  '😀', '😊', '🙂', '😉', '😅', '😂', '🥲', '😔',
  '🙁', '😢', '😮', '🤔', '😎', '🥳', '😴', '🤝',
  '👍', '👎', '👏', '🙏', '💪', '👀', '👋', '🫡',
  '✅', '❌', '⚠️', '❗', '❓', '💡', '🔥', '🎉',
  '📎', '📷', '📄', '📌', '🔧', '🐛', '🚀', '⏰',
] as const; // prettier-ignore

const RECENT_KEY = 'nocosupport:recent-emoji';
const RECENT_LIMIT = 16;
// Emoji from Unicode versions the systems in use may not draw yet show as an empty box.
const NEWEST_VERSION = 15;

// Emojibase's group numbers; its group 2, skin tone and hair parts, is not for picking.
const GROUPS = [
  [0, 'smileys'],
  [1, 'people'],
  [3, 'animals'],
  [4, 'food'],
  [5, 'travel'],
  [6, 'activities'],
  [7, 'objects'],
  [8, 'symbols'],
  [9, 'flags'],
] as const;

interface EmojiRow {
  readonly emoji: string;
  readonly label: string;
  readonly tags?: readonly string[];
  readonly group?: number;
  readonly version: number;
}

function readRecent(): string[] {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(RECENT_KEY) ?? '[]',
    );
    return Array.isArray(stored)
      ? stored.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function remember(emoji: string): void {
  try {
    localStorage.setItem(
      RECENT_KEY,
      JSON.stringify(
        [emoji, ...readRecent().filter((item) => item !== emoji)].slice(
          0,
          RECENT_LIMIT,
        ),
      ),
    );
  } catch {
    // Only a convenience: without storage the picker has no recent row.
  }
}

/** Every emoji in the language's names, loaded when the picker first opens: the data is large for what it is. */
function useEmojiRows(locale: string): readonly EmojiRow[] | undefined {
  const [rows, setRows] = useState<readonly EmojiRow[]>();
  const language = locale.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  useEffect(() => {
    let active = true;
    const data =
      language === 'zh'
        ? import('emojibase-data/zh/data.json')
        : import('emojibase-data/en/data.json');
    data.then(
      (module) => {
        if (!active) return;
        setRows(
          (module.default as unknown as readonly EmojiRow[]).filter(
            (row) =>
              row.group !== undefined &&
              row.group !== 2 &&
              row.version <= NEWEST_VERSION,
          ),
        );
      },
      () => {
        // The common ones still work without the rest.
        if (active) setRows([]);
      },
    );
    return () => {
      active = false;
    };
  }, [language]);
  return rows;
}

function EmojiGrid({
  emoji,
  labels,
  onPick,
}: {
  readonly emoji: readonly string[];
  readonly labels: ReadonlyMap<string, string>;
  readonly onPick: (emoji: string) => void;
}): ReactElement {
  return (
    <div className='grid grid-cols-8'>
      {emoji.map((item) => (
        <Button
          key={item}
          type='button'
          variant='ghost'
          title={labels.get(item)}
          aria-label={labels.get(item) ?? item}
          className='aspect-square h-auto rounded-md border-0 p-0 text-lg font-normal transition-colors hover:bg-hover focus-visible:bg-hover dark:hover:bg-hover'
          onClick={() => onPick(item)}
        >
          {item}
        </Button>
      ))}
    </div>
  );
}

function EmojiPanel({
  onPick,
}: {
  readonly onPick: (emoji: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const rows = useEmojiRows(locale);
  const [query, setQuery] = useState('');
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [recent] = useState(readRecent);
  const labels = useMemo(
    () => new Map((rows ?? []).map((row) => [row.emoji, row.label])),
    [rows],
  );
  const needle = query.trim().toLowerCase();
  const found = useMemo(
    () =>
      needle
        ? (rows ?? []).filter(
            (row) =>
              row.label.toLowerCase().includes(needle) ||
              row.tags?.some((tag) => tag.toLowerCase().includes(needle)),
          )
        : [],
    [rows, needle],
  );
  const heading = (text: string): ReactElement => (
    <h3 className='sticky top-0 z-10 bg-popover px-1 py-1 text-xs font-medium text-muted-foreground'>
      {text}
    </h3>
  );
  return (
    <div className='flex flex-col gap-1.5'>
      <Input
        // Typing narrows the list at once, as the pointer has nothing to do yet.
        autoFocus
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          const first = found[0];
          if (first) onPick(first.emoji);
        }}
        placeholder={t('attachments.editor.emojiSearch')}
        aria-label={t('attachments.editor.emojiSearch')}
        className='h-8'
      />
      <div className='h-72 overflow-y-auto [scrollbar-gutter:stable] [scrollbar-width:thin]'>
        {needle ? (
          found.length ? (
            <EmojiGrid
              emoji={found.map((row) => row.emoji)}
              labels={labels}
              onPick={onPick}
            />
          ) : (
            <p className='px-1 py-6 text-center text-sm text-muted-foreground'>
              {rows ? t('attachments.editor.emojiEmpty') : t('status.loading')}
            </p>
          )
        ) : (
          <>
            {recent.length ? (
              <section>
                {heading(t('attachments.editor.emojiGroups.recent'))}
                <EmojiGrid emoji={recent} labels={labels} onPick={onPick} />
              </section>
            ) : null}
            <section>
              {heading(t('attachments.editor.emojiGroups.common'))}
              <EmojiGrid emoji={COMMON} labels={labels} onPick={onPick} />
            </section>
            {GROUPS.map(([group, key]) => {
              const emoji = (rows ?? [])
                .filter((row) => row.group === group)
                .map((row) => row.emoji);
              return emoji.length ? (
                // Drawn as it scrolls near: there are nearly two thousand of them.
                <section
                  key={key}
                  className='[contain-intrinsic-size:auto_16rem] [content-visibility:auto]'
                >
                  {heading(t(`attachments.editor.emojiGroups.${key}`))}
                  <EmojiGrid emoji={emoji} labels={labels} onPick={onPick} />
                </section>
              ) : null;
            })}
          </>
        )}
      </div>
    </div>
  );
}

/** Picks an emoji for the rich text box it sits in, which `onPick` types at its caret. */
export function EmojiButton({
  disabled = false,
  onPick,
}: {
  readonly disabled?: boolean;
  readonly onPick: (emoji: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const label = t('attachments.editor.emoji');
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            disabled={disabled}
            aria-label={label}
            title={label}
            // As the toolbar's own buttons are (`RichTextToolbarButton`), keeping the caret where it is.
            className={RICH_TEXT_TOOL_CLASS}
            onMouseDown={(event) => event.preventDefault()}
          />
        }
      >
        <SmileIcon />
      </PopoverTrigger>
      <PopoverContent align='start' side='top' className='w-80 p-2'>
        <EmojiPanel
          onPick={(emoji) => {
            remember(emoji);
            setOpen(false);
            onPick(emoji);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
