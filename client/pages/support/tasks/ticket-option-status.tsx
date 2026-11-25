import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { useTicketFormat } from '../tickets/format.js';
import { SubstatusIcon } from '../tickets/substatus-icon.js';
import type { SubstatusRef } from '../tickets/types.js';

/** A ticket's status at the end of its row in a picker, quieter than the ticket it qualifies. */
export function TicketOptionStatus({
  substatus,
}: {
  readonly substatus: SubstatusRef;
}): ReactElement {
  const format = useTicketFormat();
  return (
    <span className='ml-auto flex shrink-0 items-center gap-1 pl-2 text-xs font-normal text-muted-foreground'>
      <SubstatusIcon
        status={substatus.status}
        substatusKey={substatus.key}
        className='size-3.5'
      />
      {format.substatusName(substatus)}
    </span>
  );
}

/** Where a ticket merged into another went, at the end of its row in a picker, in place of its status. */
export function TicketOptionMerged({
  number,
}: {
  readonly number: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <span className='ml-auto shrink-0 pl-2 text-xs font-normal text-muted-foreground'>
      {t('tickets.mergedInto', { number })}
    </span>
  );
}
