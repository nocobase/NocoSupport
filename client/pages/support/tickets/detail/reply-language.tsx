import { useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { LongText } from '#components/long-text';
import { Markdown } from '#components/markdown';
import { useRichTextFullscreen } from '#components/rich-text-editor';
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { cn } from 'cn';

import { useLanguageName } from '../../languages.js';
import {
  FOUND,
  sameLanguage,
  type ReplyLanguageState,
} from './reply-language-data.js';

/**
 * Beside the reply's send button, while translating is on: which language the customer is answered in, which a
 * colleague may change, and, when it is not the team's and the box does not hold a translation yet, the button that puts
 * the reply into it for the colleague to check before they send it.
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
  readonly onTranslate: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  if (!state.enabled) return null;
  const sourceHint =
    state.source === 'person'
      ? t('tickets.replyLanguage.sources.person')
      : state.source === 'requested'
        ? t('tickets.replyLanguage.sources.requested')
        : state.source === 'detected'
          ? t('tickets.replyLanguage.sources.detected')
          : null;
  const customerHint = sourceHint
    ? `${t('tickets.replyLanguage.customerLanguage')} · ${sourceHint}`
    : t('tickets.replyLanguage.customerLanguage');
  // The customer's language, which a colleague may change: named (`full`), or as the arrow at the end of the translate
  // button, whose words name it already.
  const picker = (full: boolean) => (
    <Select
      value={state.shown}
      disabled={disabled || state.saving}
      items={{
        ...Object.fromEntries(
          state.languages.map((tag) => [tag, languageName(tag)]),
        ),
        [FOUND]: t('tickets.replyLanguage.found'),
      }}
      onValueChange={(value) => {
        if (value) void state.choose(value);
      }}
    >
      <SelectTrigger
        size='sm'
        aria-label={t('tickets.replyLanguage.customerLanguage')}
        className={cn(
          'h-7 w-auto gap-1 border-transparent bg-transparent text-xs text-muted-foreground shadow-none hover:bg-muted hover:text-foreground dark:bg-transparent',
          full
            ? 'px-1.5'
            : // The arrow of the translate button, in its colour, on the tint they share.
              'rounded-none px-1.5 text-primary hover:bg-primary/15 hover:text-primary data-[size=sm]:rounded-none dark:hover:bg-primary/20 [&_svg]:text-primary',
        )}
      >
        {full ? (
          <SelectValue placeholder={t('tickets.replyLanguage.unknown')} />
        ) : (
          <span className='sr-only'>
            <SelectValue />
          </span>
        )}
      </SelectTrigger>
      {/* As wide as its longest choice, not the trigger: the arrow alone is narrow. */}
      <SelectContent
        className='w-max'
        // Above the button, opening upward: the box sits low on the page, where a list laid over the trigger is cut off.
        side='top'
        align='end'
        alignItemWithTrigger={false}
      >
        {/* One group, the rule within it: the same air above and below every choice, the first one too. */}
        <SelectGroup>
          {state.source === 'person' ? (
            // First: handing the choice back to the agent, which reads it from the customer's messages.
            <>
              <SelectItem value={FOUND}>
                <SparklesIcon className='text-muted-foreground' />
                {t('tickets.replyLanguage.found')}
              </SelectItem>
              <SelectSeparator />
            </>
          ) : null}
          {state.languages.map((tag) => (
            <SelectItem key={tag} value={tag}>
              {languageName(tag)}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
  // Under the pointer, whichever part: that the language is the customer's, and why.
  const hinted = (child: ReactElement) => (
    <Tooltip>
      <TooltipTrigger render={<span className='inline-flex' />}>
        {child}
      </TooltipTrigger>
      <TooltipContent>{customerHint}</TooltipContent>
    </Tooltip>
  );
  // One button, as the send button is: "translate into English", and its arrow to choose another language; once the box
  // holds a translation in the customer's language, or they read the team's, the language alone. Choosing another
  // language after translating brings the button back, to translate what was written into that one.
  const translated = Boolean(
    translatedTo &&
    state.customer &&
    sameLanguage(translatedTo, state.customer),
  );
  if (!(state.differs && state.customer && !translated))
    return hinted(picker(true));
  return (
    // One tinted shape, the two parts parted by a thin rule, in the primary colour while the reply still waits to be
    // translated: the step that is due.
    <span className='inline-flex h-7 items-center overflow-hidden rounded-md bg-primary/10 dark:bg-primary/15'>
      {hinted(
        <Button
          type='button'
          variant='ghost'
          size='sm'
          className='h-7 gap-1 rounded-none px-2 text-xs text-primary hover:bg-primary/15 hover:text-primary dark:hover:bg-primary/20'
          disabled={disabled || state.translating || !canTranslate}
          onClick={onTranslate}
        >
          {state.translating ? (
            <Spinner data-icon='inline-start' />
          ) : (
            <SparklesIcon data-icon='inline-start' />
          )}
          {t('tickets.replyLanguage.translate', {
            language: languageName(state.customer),
          })}
        </Button>,
      )}
      <span aria-hidden className='h-4 w-px bg-primary/25' />
      {picker(false)}
    </span>
  );
}

/**
 * Beside the translation in the box, once it holds one (the editor's `aside`): that it does and to check it, the way
 * back to what was written, and what was written, to check the translation against.
 */
export function OriginalInBox({
  state,
  original,
  translatedTo,
  onRestore,
}: {
  readonly state: ReplyLanguageState;
  readonly original: string;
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
      <div className='flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground'>
        <span>
          {t('tickets.original.label', { language: languageName(state.team) })}
        </span>
        <span className='ml-auto inline-flex flex-wrap items-center gap-x-1'>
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
            className='h-auto p-0 text-xs'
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
