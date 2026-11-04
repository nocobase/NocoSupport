import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

/** A record's field with nothing in it, in a card; marked so its row does not offer to copy it. */
export function EmptyValue(): ReactElement {
  const { t } = useTranslation();
  return (
    <span data-placeholder='' className='text-muted-foreground'>
      {t('support.none')}
    </span>
  );
}
