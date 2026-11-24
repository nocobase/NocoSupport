import { useTranslation } from '@nocobase/i18n/client';
import { SentenceGap } from '#components/sentence-gap';
import type { ReactElement } from 'react';

import type { FullBody, RefusedFile } from './types.js';

/**
 * Under a mail shown cut short: that only its beginning is shown, how long the whole is, and a link opening the whole
 * text as plain text in a tab of its own, which the browser shows at once where rendering it here would stall the page.
 */
/** Under a message made from mail whose body could not be downloaded: that it holds a preview at most. */
export function MissingBodyNotice(): ReactElement {
  const { t } = useTranslation();
  return (
    <p className='text-xs text-muted-foreground'>{t('mail.bodyMissing')}</p>
  );
}

export function FullBodyNotice({
  body,
}: {
  readonly body: FullBody;
}): ReactElement {
  const { t, i18n } = useTranslation();
  return (
    <p className='text-xs text-muted-foreground'>
      {t('mail.bodyCut', { length: body.length.toLocaleString(i18n.language) })}
      <SentenceGap />
      <a
        className='text-primary hover:text-primary/80'
        href={body.url}
        target='_blank'
        rel='noopener noreferrer'
      >
        {t('mail.fullBody')}
      </a>
    </p>
  );
}

/**
 * The attachments the upload policy left out, each with why: under a message made from mail (`refusedFiles`), or on a
 * pending mail before it is claimed (`willRefuseFiles`).
 */
export function RefusedFilesNotice({
  files,
  pending = false,
}: {
  readonly files: readonly RefusedFile[];
  readonly pending?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const list = files
    .map(({ name, reason }) =>
      t('mail.refusedFile', {
        name,
        reason: t(`mail.refusalReasons.${reason}`, {
          defaultValue: reason,
        }),
      }),
    )
    .join(t('mail.ccSeparator'));
  return (
    <p className='text-xs text-muted-foreground'>
      {t(pending ? 'mail.willRefuseFiles' : 'mail.refusedFiles', { list })}
    </p>
  );
}

/** Under a reply shown without the earlier mail it quoted, which the ticket holds already: the whole mail in a tab. */
export function QuoteHiddenNotice({
  url,
}: {
  readonly url: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <p className='text-xs text-muted-foreground'>
      {t('mail.quoteHidden')}
      <SentenceGap />
      <a
        className='text-primary hover:text-primary/80'
        href={url}
        target='_blank'
        rel='noopener noreferrer'
      >
        {t('mail.wholeMail')}
      </a>
    </p>
  );
}
