import { useTranslation } from '@nocobase/i18n/client';
import {
  ChevronDownIcon,
  LanguagesIcon,
  RefreshCwIcon,
  RotateCwIcon,
} from 'lucide-react';
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useState,
} from 'react';

import { LongText } from '#components/long-text';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Spinner } from '#components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { cn } from 'cn';

import { EntryMarkdown } from '../../attachments/entry-markdown.js';
import type { AttachedFile } from '../../attachments/types.js';
import { TEAM_LANGUAGES, useLanguageName } from '../../languages.js';
import type { Translation } from './translation-data.js';
import { Hint } from '#components/hint';

/**
 * Under what a customer wrote: its translation into the viewer's language, marked as one and from which language, which
 * the reader can fold away, or have translated again; the original above it stays as it was. Nothing is translated
 * until asked, so before that, under words in another language, the way to ask. Nothing when it needed none.
 */
export function TranslationBlock({
  translation,
  files,
  offer,
  translated = [],
  languagesAbove = false,
  whole = false,
  onTranslate,
}: {
  /** The languages are chosen beside the message's More button: none is offered again here. */
  readonly languagesAbove?: boolean;
  /** Shown whole rather than folded to a few lines, where what holds it scrolls (a draft's card). */
  readonly whole?: boolean;
  readonly translation: Translation | undefined;
  /** The message's files, which links in the translation may show. */
  readonly files?: readonly AttachedFile[];
  /** The language to offer translating it into while it has not been, the team's; given only when it looks written in another. */
  readonly offer?: string;
  /** Every language it was translated into, kept for everyone: choosing one of them shows it with no model call. */
  readonly translated?: readonly string[];
  /**
   * Shows it in `language` (else the viewer's), translating it when it is not yet, or once more with `again`; without it,
   * for who may not, it is not offered.
   */
  readonly onTranslate?: (language?: string, again?: boolean) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  const [open, setOpen] = useState(true);
  if (!translation)
    return offer && onTranslate ? (
      <div className='flex w-fit items-center gap-0.5 text-xs text-muted-foreground'>
        <Button
          type='button'
          variant='link'
          size='sm'
          className='h-auto gap-1 p-0 text-xs font-normal text-muted-foreground no-underline hover:text-foreground hover:no-underline'
          onClick={() => onTranslate()}
        >
          {/* No data-icon: the size's padding for a leading icon would push it in from the text above. */}
          <LanguagesIcon aria-hidden='true' className='size-3.5' />
          {t('tickets.translation.translateInto', {
            language: languageName(offer),
          })}
        </Button>
        <OtherLanguages translated={translated} onChoose={onTranslate} />
      </div>
    ) : null;
  // What it was translated into, and so what translating it again keeps to.
  const target = translation.targetLanguage ?? offer;
  const pending = translation.state === 'pending';
  // A quiet link, as folding it away is.
  const quiet =
    'h-auto shrink-0 p-0 text-xs font-normal text-muted-foreground no-underline hover:text-foreground hover:no-underline';
  // On its way with nothing yet to show, the first time.
  if (pending && !translation.text)
    return (
      <p
        role='status'
        className='flex items-center gap-1.5 text-xs text-muted-foreground'
      >
        <Spinner className='size-3.5' />
        {t('tickets.translation.pending')}
      </p>
    );
  if (translation.state === 'failed')
    return (
      <p className='flex items-center gap-2 text-xs text-muted-foreground'>
        {t('tickets.translation.failed')}
        {onTranslate ? (
          <Button
            type='button'
            variant='outline'
            size='xs'
            className='h-6 gap-1 text-xs'
            onClick={() => onTranslate(target, true)}
          >
            <RotateCwIcon data-icon='inline-start' className='size-3' />
            {t('tickets.translation.retry')}
          </Button>
        ) : null}
      </p>
    );
  // The title's translation is under the ticket's title, not here: the message shows only what was written.
  // Found to need none: nothing under it, the one who asked having been told in passing (`translation-data.ts`).
  if (!translation.text) return null;
  // Both languages, always: a colleague may read it in any of them.
  // Both languages where the source is known; what the agents wrote is translated without finding its language first.
  const from =
    translation.language && target
      ? t('tickets.translation.fromInto', {
          language: languageName(translation.language),
          target: languageName(target),
        })
      : target
        ? t('tickets.translation.into', { target: languageName(target) })
        : t('tickets.translation.label');
  return (
    // Set off from the original by a dashed rule and some air, the original's own text above it untouched.
    <div className='mt-1 flex flex-col gap-2 border-t border-dashed border-foreground/15 pt-2.5'>
      <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
        {pending ? (
          <Spinner className='size-3.5 shrink-0' />
        ) : (
          <LanguagesIcon aria-hidden='true' className='size-3.5 shrink-0' />
        )}
        <span
          className='min-w-0 truncate'
          role={pending ? 'status' : undefined}
        >
          {pending ? t('tickets.translation.pending') : from}
        </span>
        {onTranslate && !pending ? (
          // Beside where it came from, as something done to the translation; folding it away stays at the far end.
          <>
            {/* As the similar tickets' look again beside its time: the same icon, size and tooltip. */}
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon-xs'
                    aria-label={t('tickets.translation.retry')}
                    className='text-muted-foreground'
                    onClick={() => onTranslate(target, true)}
                  />
                }
              >
                <RefreshCwIcon />
              </TooltipTrigger>
              <TooltipContent>{t('tickets.translation.retry')}</TooltipContent>
            </Tooltip>
            {target && !languagesAbove ? (
              <OtherLanguages translated={translated} onChoose={onTranslate} />
            ) : null}
          </>
        ) : null}
        <Button
          type='button'
          variant='link'
          size='sm'
          className={cn(quiet, 'ml-auto')}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? t('tickets.translation.hide') : t('tickets.translation.show')}
        </Button>
      </div>
      {open ? (
        // The earlier translation, dimmed while the new one is on its way.
        <div className={pending ? 'opacity-60' : undefined}>
          {whole ? (
            <EntryMarkdown files={files}>{translation.text}</EntryMarkdown>
          ) : (
            <LongText lines={5}>
              <EntryMarkdown files={files}>{translation.text}</EntryMarkdown>
            </LongText>
          )}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The languages a piece can be translated into, in a menu behind a quiet chevron beside the way to translate it: the
 * twelve a team can work in.
 */
function OtherLanguages({
  translated,
  original,
  onChoose,
  iconOnly = false,
  label,
}: {
  /** Words between the translate icon and the chevron, as a quiet link: under a ticket's title, where no More button stands beside it. */
  readonly label?: string;
  /** The language it was written in before it was translated and sent: marked as the original, shown with no model call. */
  readonly original?: string;
  /** The translate icon before the chevron as its trigger, beside a message's More button, where no language is offered by itself. */
  readonly iconOnly?: boolean;
  /** Marked as ready to read, with no model call. */
  readonly translated: readonly string[];
  readonly onChoose: (language: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          label ? (
            <Button
              type='button'
              variant='link'
              size='sm'
              className='h-auto w-fit gap-1 p-0 text-xs font-normal text-muted-foreground no-underline hover:text-foreground hover:no-underline'
            />
          ) : iconOnly ? (
            // The translate icon alone, as the More button beside it is: what it opens says what it does.
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              aria-label={t('tickets.translation.translate')}
              className='text-muted-foreground'
            />
          ) : (
            <Button
              type='button'
              variant='ghost'
              size='icon-xs'
              aria-label={t('tickets.translation.otherLanguage')}
              className='size-4 text-muted-foreground hover:text-foreground'
            />
          )
        }
      >
        {label ? (
          <>
            <LanguagesIcon aria-hidden='true' className='size-3' />
            {label}
          </>
        ) : iconOnly ? (
          <LanguagesIcon />
        ) : null}
        {iconOnly && !label ? null : (
          <ChevronDownIcon className={label ? 'size-3' : 'size-3.5'} />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align='start' className='w-auto min-w-36'>
        <LanguageItems
          translated={translated}
          original={original}
          onChoose={onChoose}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The languages to translate into, in a menu of their own or a More menu's Translate submenu. */
function LanguageItems({
  translated,
  original,
  onChoose,
}: {
  readonly translated: readonly string[];
  readonly original?: string;
  readonly onChoose: (language: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>
        {t('tickets.translation.menuLabel')}
      </DropdownMenuLabel>
      {TEAM_LANGUAGES.map((language) => (
        <DropdownMenuItem key={language} onClick={() => onChoose(language)}>
          {languageName(language)}
          {language === original || translated.includes(language) ? (
            // Said in words: a check mark reads as the language chosen.
            <span className='ml-auto pl-4 text-xs text-muted-foreground'>
              {language === original
                ? t('tickets.translation.original')
                : t('tickets.translation.translated')}
            </span>
          ) : null}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}

/**
 * Where a translate control stands on a phone, where a message or a title keeps one More menu rather than a row of
 * icons: in that menu as its Translate submenu (`menu`), or outside it saying only that a first translation is on its
 * way (`status`), as it is said beside the More button.
 */
type TranslatePlace = 'menu' | 'status';
const TranslatePlaceContext = createContext<TranslatePlace | null>(null);

export function TranslateIn({
  place,
  children,
}: {
  readonly place: TranslatePlace;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <TranslatePlaceContext.Provider value={place}>
      {children}
    </TranslatePlaceContext.Provider>
  );
}

/**
 * The way to have a message translated, beside its More button while it has no translation in view: the translate icon
 * with a chevron, as quiet as the More button, opening the languages to choose from.
 */
export function TranslateControl({
  translated = [],
  original,
  pending = false,
  label,
  onTranslate,
}: {
  /** Said beside the icon, where it stands by itself (under a ticket's title). */
  readonly label?: string;
  readonly translated?: readonly string[];
  /** The language a reply was written in before it was translated and sent, marked as the original. */
  readonly original?: string;
  /** Translating it for the first time: said here, where it was asked for, rather than under the message. */
  readonly pending?: boolean;
  readonly onTranslate: (language?: string) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const place = useContext(TranslatePlaceContext);
  if (place === 'menu')
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <LanguagesIcon />
          {t('tickets.translation.translate')}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className='min-w-36'>
          <LanguageItems
            translated={translated}
            original={original}
            onChoose={onTranslate}
          />
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    );
  if (place === 'status' && !pending) return null;
  if (pending)
    return (
      <span
        role='status'
        className='flex items-center gap-1.5 px-1.5 text-xs text-muted-foreground'
      >
        <Spinner className='size-3.5' />
        {t('tickets.translation.pending')}
      </span>
    );
  return (
    <OtherLanguages
      iconOnly
      label={label}
      translated={translated}
      original={original}
      onChoose={onTranslate}
    />
  );
}

/**
 * Under a reply translated before it was sent: what the colleague wrote, in the team's language, for the team to read;
 * the customer was sent only the translation above it.
 */
export function OriginalBlock({
  original,
  files,
  open: openProp,
  onOpenChange,
}: {
  readonly original: {
    readonly content: string;
    readonly language: string | null;
  };
  readonly files?: readonly AttachedFile[];
  /** Held by the message, whose language menu opens it too. */
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  // Folded until asked for: the reply as the customer read it is what the conversation shows.
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openProp ?? ownOpen;
  const setOpen = (next: (value: boolean) => boolean): void => {
    const value = next(open);
    setOwnOpen(value);
    onOpenChange?.(value);
  };
  return (
    <div className='mt-1 flex flex-col gap-2 border-t border-dashed border-foreground/15 pt-2.5'>
      <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
        <LanguagesIcon aria-hidden='true' className='size-3.5 shrink-0' />
        <Hint
          text={t('tickets.original.hint')}
          render={<span className='min-w-0 truncate' />}
        >
          {original.language
            ? t('tickets.original.label', {
                language: languageName(original.language),
              })
            : t('tickets.original.plain')}
        </Hint>
        <Button
          type='button'
          variant='link'
          size='sm'
          className='ml-auto h-auto shrink-0 p-0 text-xs font-normal text-muted-foreground no-underline hover:text-foreground hover:no-underline'
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? t('tickets.original.hide') : t('tickets.original.show')}
        </Button>
      </div>
      {open ? (
        <div className='min-w-0'>
          <LongText lines={5}>
            <EntryMarkdown files={files}>{original.content}</EntryMarkdown>
          </LongText>
        </div>
      ) : null}
    </div>
  );
}
