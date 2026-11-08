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
