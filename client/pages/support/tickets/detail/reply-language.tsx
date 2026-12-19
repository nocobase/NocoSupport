import { useTranslation } from '@nocobase/i18n/client';
import { LanguagesIcon, SparklesIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { LongText } from '#components/long-text';
import { Markdown } from '#components/message-markdown';
import { useRichTextFullscreen } from '#components/rich-text-fullscreen';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Spinner } from '#components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

import { cn } from 'cn';

import { useLanguageName } from '../../languages.js';
import {
  sameLanguage,
  type ReplyLanguageState,
} from './reply-language-data.js';

/**
 * Beside the reply's send button, while translating is on: the translate icon, as a message's is, opening the languages
 * to put the reply into, the customer's first and marked as theirs. It is tinted while the customer reads another
 * language and the box does not hold a translation into it yet: the step that is due.
 */
export function ReplyLanguageControls({
  state,
  canTranslate,
  translatedTo,
  disabled,
  onTranslate,
}: {
  readonly state: ReplyLanguageState;
  /** Something is written to translate. */
  readonly canTranslate: boolean;
  /** The language the box holds a translation in, or null while it holds what was written. */
  readonly translatedTo: string | null;
  readonly disabled?: boolean;
  readonly onTranslate: (language: string) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  if (!state.enabled) return null;
  // The customer's own, as their messages or request say, before a colleague chose another for this reply.
  const customer = state.detected ?? state.customer;
  const languages = customer
    ? [
        state.languages.find((tag) => sameLanguage(tag, customer)) ?? customer,
        ...state.languages.filter((tag) => !sameLanguage(tag, customer)),
      ]
    : state.languages;
  const due = Boolean(
    state.differs &&
    state.customer &&
    !(translatedTo && sameLanguage(translatedTo, state.customer)),
  );
  const label = due
    ? t('tickets.replyLanguage.translate', {
        language: languageName(state.customer!),
      })
    : t('tickets.translation.translate');
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  aria-label={label}
                  disabled={disabled || state.translating || !canTranslate}
                  className={cn(
                    'text-muted-foreground',
                    due &&
                      'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary dark:bg-primary/15 dark:hover:bg-primary/20',
                  )}
                />
              }
            />
          }
        >
          {state.translating ? <Spinner /> : <LanguagesIcon />}
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      {/* Above the button, opening upward: the box sits low on the page, where a menu below it is cut off. */}
      <DropdownMenuContent side='top' align='end' className='w-auto min-w-40'>
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            {t('tickets.translation.menuLabel')}
          </DropdownMenuLabel>
          {languages.map((tag) => {
            const mark =
              customer && sameLanguage(tag, customer)
                ? t('tickets.replyLanguage.customerLanguage')
                : translatedTo && sameLanguage(tag, translatedTo)
                  ? t('tickets.translation.translated')
                  : null;
            return (
              <DropdownMenuItem key={tag} onClick={() => onTranslate(tag)}>
                {languageName(tag)}
                {mark ? (
                  <span className='ml-auto pl-4 text-xs text-muted-foreground'>
                    {mark}
                  </span>
                ) : null}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Beside the translation in the box, once it holds one (the editor's `aside`): that it does and to check it, the way
 * back to what was written, and what was written, to check the translation against.
 */
export function OriginalInBox({
  original,
  language,
  translatedTo,
  onRestore,
}: {
  readonly original: string;
  /** The language it was written in, as its words tell; null when they do not, and none is said. */
  readonly language: string | null;
  readonly translatedTo: string;
  readonly onRestore: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  // In full screen, a column of its own beside the translation, read whole; otherwise a few lines under it.
  const wide = useRichTextFullscreen();
  const text = (
    <Markdown className='text-sm text-muted-foreground'>{original}</Markdown>
  );
  return (
    <div
      className={cn(
        'flex flex-col text-sm',
        wide
          ? 'gap-3 bg-muted/30 px-4 py-6 md:min-h-full md:px-8'
          : 'gap-1.5 border-t border-dashed px-1 pt-2 pb-1',
      )}
    >
      {/* One line: what follows is the original, and, at its end, that the box holds a translation and the way back. */}
      {/* The label's `mr-auto` sets the rest at the line's end while it fits there; wrapped onto a line of its own (a
          narrow screen), it starts that line at the left rather than hanging at the right. */}
      <div className='flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground'>
        <span className='mr-auto'>
          {language
            ? t('tickets.original.label', { language: languageName(language) })
            : t('tickets.original.plain')}
        </span>
        <span className='inline-flex flex-wrap items-center gap-x-1'>
          <SparklesIcon aria-hidden className='size-3.5' />
          <span>
            {t('tickets.replyLanguage.translated', {
              language: languageName(translatedTo),
            })}
          </span>
          <Button
            type='button'
            variant='link'
            size='sm'
            // Its colour says it can be pressed: no underline under the pointer either.
            className='h-auto p-0 text-xs hover:no-underline'
            onClick={onRestore}
          >
            {t('tickets.replyLanguage.restore')}
          </Button>
        </span>
      </div>
      {wide ? text : <LongText lines={3}>{text}</LongText>}
    </div>
  );
}

/**
 * Asked when a reply is about to go untranslated to a customer who reads another language: translate it first (the
 * colleague then checks it and sends), or send it as written, as someone writing in the customer's language does.
 */
export function UntranslatedReplyQuestion({
  open,
  customer,
  translatedTo,
  onTranslate,
  onSend,
  onCancel,
}: {
  readonly open: boolean;
  readonly customer: string;
  /** The language the reply was translated into, when it is not the customer's (they changed it since); else null. */
  readonly translatedTo: string | null;
  readonly onTranslate: () => void;
  readonly onSend: () => void;
  readonly onCancel: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  const language = languageName(customer);
  // Translated, but into another language than the customer's: said as it is, not as untranslated.
  const translated = translatedTo ? languageName(translatedTo) : null;
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {translated
              ? t('tickets.replyLanguage.otherTitle', { language, translated })
              : t('tickets.replyLanguage.unsentTitle', { language })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {translated
              ? t('tickets.replyLanguage.otherDescription', {
                  language,
                  translated,
                })
              : t('tickets.replyLanguage.unsentDescription', { language })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('actions.cancel')}</AlertDialogCancel>
          <AlertDialogAction variant='outline' onClick={onSend}>
            {t('tickets.replyLanguage.sendAnyway')}
          </AlertDialogAction>
          <AlertDialogAction onClick={onTranslate}>
            <SparklesIcon data-icon='inline-start' />
            {t('tickets.replyLanguage.translate', { language })}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
