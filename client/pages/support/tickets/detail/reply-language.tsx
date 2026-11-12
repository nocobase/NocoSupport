import { useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { LongText } from '#components/long-text';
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
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { useLanguageName } from '../../languages.js';
import { FOUND, type ReplyLanguageState } from './reply-language-data.js';

/**
 * Beside the reply's send button, while translating is on: which language the customer is answered in, which a
 * colleague may change, and, when it is not the team's and the box does not hold a translation yet, the button that puts
 * the reply into it for the colleague to check before they send it.
 */
export function ReplyLanguageControls({
  state,
  canTranslate,
  translated,
  disabled,
  onTranslate,
}: {
  readonly state: ReplyLanguageState;
  /** Something is written to translate. */
  readonly canTranslate: boolean;
  /** The box holds a translation. */
  readonly translated: boolean;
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
  // The customer's language, which a colleague may change: under the pointer it says it is the customer's, and why.
  const language = (
    <Tooltip>
      <TooltipTrigger render={<span className='inline-flex' />}>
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
            className='h-7 w-auto gap-1 border-transparent bg-transparent px-1.5 text-xs text-muted-foreground shadow-none hover:bg-muted hover:text-foreground dark:bg-transparent'
          >
            <SelectValue placeholder={t('tickets.replyLanguage.unknown')} />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {state.languages.map((tag) => (
                <SelectItem key={tag} value={tag}>
                  {languageName(tag)}
                </SelectItem>
              ))}
              {state.source === 'person' ? (
                <SelectItem value={FOUND}>
                  {t('tickets.replyLanguage.found')}
                </SelectItem>
              ) : null}
            </SelectGroup>
          </SelectContent>
        </Select>
      </TooltipTrigger>
      <TooltipContent>
        {sourceHint
          ? `${t('tickets.replyLanguage.customerLanguage')} · ${sourceHint}`
          : t('tickets.replyLanguage.customerLanguage')}
      </TooltipContent>
    </Tooltip>
  );
  // Read as one phrase, "translate into English", while the box holds what is to be translated; once it holds a
  // translation, or the customer reads the team's language, the language alone.
  return state.differs && state.customer && !translated ? (
    <span className='inline-flex items-center'>
      <Button
        type='button'
        variant='ghost'
        size='sm'
        className='h-7 gap-1 pr-0.5 pl-1.5 text-xs text-muted-foreground hover:text-foreground'
        // Read aloud as the whole phrase, the language beside it being a control of its own.
        aria-label={t('tickets.replyLanguage.translate', {
          language: languageName(state.customer),
        })}
        disabled={disabled || state.translating || !canTranslate}
        onClick={onTranslate}
      >
        {state.translating ? (
          <Spinner data-icon='inline-start' />
        ) : (
          <SparklesIcon data-icon='inline-start' />
        )}
        {t('tickets.replyLanguage.translateShort')}
      </Button>
      {language}
    </span>
  ) : (
    language
  );
}

/** Above the box once it holds a translation: that it does, the way back, and what was written, to check it against. */
export function TranslatedNotice({
  state,
  translatedTo,
  original,
  onRestore,
}: {
  readonly state: ReplyLanguageState;
  readonly translatedTo: string;
  readonly original: string;
  readonly onRestore: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  return (
    <div className='flex flex-col gap-1.5'>
      <p className='text-xs text-muted-foreground'>
        {t('tickets.replyLanguage.translated', {
          language: languageName(translatedTo),
        })}{' '}
        <Button
          type='button'
          variant='link'
          size='sm'
          className='h-auto p-0 text-xs'
          onClick={onRestore}
        >
          {t('tickets.replyLanguage.restore')}
        </Button>
      </p>
      <div className='flex flex-col gap-1 rounded-md bg-muted/60 px-3 py-2 text-sm'>
        <span className='text-xs text-muted-foreground'>
          {t('tickets.original.label', {
            language: languageName(state.team),
          })}
        </span>
        <LongText lines={3}>
          <p className='break-words whitespace-pre-wrap text-muted-foreground'>
            {original}
          </p>
        </LongText>
      </div>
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
  onTranslate,
  onSend,
  onCancel,
}: {
  readonly open: boolean;
  readonly customer: string;
  readonly onTranslate: () => void;
  readonly onSend: () => void;
  readonly onCancel: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  const language = languageName(customer);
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
            {t('tickets.replyLanguage.unsentTitle', { language })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('tickets.replyLanguage.unsentDescription', { language })}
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
