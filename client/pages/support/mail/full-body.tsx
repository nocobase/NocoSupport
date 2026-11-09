import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import type { FullBody } from './types.js';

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
      {t('mail.bodyCut', { length: body.length.toLocaleString(i18n.language) })}{' '}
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
