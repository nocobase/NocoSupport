import type { ReactElement } from 'react';

import { TicketChannel } from '../tickets/channel.js';
import type { TicketSource } from '../tickets/types.js';
import { useImGroupPlace } from './use-im-group-place.js';

/**
 * A group ticket's channel at its top: its mark, naming under the pointer the group or chat it came from, or that the
 * group was removed.
 */
export function TicketImChannel({
  ticketId,
  source,
}: {
  readonly ticketId: string;
  readonly source: TicketSource;
}): ReactElement {
  const place = useImGroupPlace(ticketId);
  return <TicketChannel source={source} large place={place} />;
}
