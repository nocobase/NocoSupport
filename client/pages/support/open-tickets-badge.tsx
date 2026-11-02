import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { Badge } from '#components/ui/badge';

/** A company's or a contact's open tickets, beside its name on its page; nothing while unknown or when there are none. */
export function OpenTicketsBadge({
  count,
}: {
  readonly count: number | null;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!count) return null;
  return (
    // The primary tint, so it reads as something to act on rather than a label.
    <Badge
      variant='secondary'
      className='bg-primary/10 text-primary tabular-nums'
    >
      {t('support.openTicketCount', { count })}
    </Badge>
  );
}
