import { useTranslation } from '@nocobase/i18n/client';
import { LanguagesIcon, SparklesIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { LongText } from '#components/long-text';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';

import { EntryMarkdown } from '../../attachments/entry-markdown.js';
import type { AttachedFile } from '../../attachments/types.js';
import { useLanguageName } from '../../languages.js';
import type { Translation } from './translation-data.js';

/**
 * Under what a customer wrote: its translation into the team's language, marked as one and from which language, which
 * the reader can fold away; the original above it stays as it was. Nothing when it needed none.
 */
export function TranslationBlock({
  translation,
  files,
}: {
  readonly translation: Translation | undefined;
  /** The message's files, which links in the translation may show. */
  readonly files?: readonly AttachedFile[];
}): ReactElement | null {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  const [open, setOpen] = useState(true);
  if (!translation) return null;
  if (translation.state === 'pending')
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
      <p className='text-xs text-muted-foreground'>
        {t('tickets.translation.failed')}
      </p>
    );
  if (!translation.text && !translation.title) return null;
  const from = translation.language
    ? t('tickets.translation.from', {
        language: languageName(translation.language),
      })
    : t('tickets.translation.label');
  return (
    // Set off from the original by a dashed rule and some air, the original's own text above it untouched.
    <div className='mt-1 flex flex-col gap-2 border-t border-dashed border-foreground/15 pt-2.5'>
      <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
        <SparklesIcon aria-hidden='true' className='size-3.5 shrink-0' />
        <span className='min-w-0 truncate'>{from}</span>
        <Button
          type='button'
          variant='link'
          size='sm'
          className='ml-auto h-auto shrink-0 p-0 text-xs font-normal text-muted-foreground no-underline hover:text-foreground hover:no-underline'
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? t('tickets.translation.hide') : t('tickets.translation.show')}
        </Button>
      </div>
      {open ? (
        <div className='flex min-w-0 flex-col gap-1'>
          {translation.title ? (
            <p className='font-medium'>{translation.title}</p>
          ) : null}
          {translation.text ? (
            <LongText lines={5}>
              <EntryMarkdown files={files}>{translation.text}</EntryMarkdown>
            </LongText>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Under a reply translated before it was sent: what the colleague wrote, in the team's language, for the team to read;
 * the customer was sent only the translation above it.
 */
export function OriginalBlock({
  original,
  files,
}: {
  readonly original: { readonly content: string; readonly language: string };
  readonly files?: readonly AttachedFile[];
}): ReactElement {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  const [open, setOpen] = useState(true);
  return (
    <div className='mt-1 flex flex-col gap-2 border-t border-dashed border-foreground/15 pt-2.5'>
      <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
        <LanguagesIcon aria-hidden='true' className='size-3.5 shrink-0' />
        <span className='min-w-0 truncate' title={t('tickets.original.hint')}>
          {t('tickets.original.label', {
            language: languageName(original.language),
          })}
        </span>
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
