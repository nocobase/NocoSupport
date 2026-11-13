import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { useListData } from '#hooks/use-list-data';

import { TicketChannel } from '../tickets/channel.js';
import type { TicketSource } from '../tickets/types.js';

/**
 * A group ticket's channel at its top, with the group or chat it came from written after the channel's mark, by the name
 * the channel gives it, or that the group was removed; the mark alone until the ticket's thread is read.
 */
export function TicketImChannel({
  ticketId,
  source,
}: {
  readonly ticketId: string;
  readonly source: TicketSource;
}): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{
    data: { group: { name: string | null } | null };
  }>(`tickets/${encodeURIComponent(ticketId)}/imThread`);
  const data = request.data?.data;
  // Once read, a ticket with no thread lost it when its group was removed: removing one forgets its threads.
  const place = data
    ? data.group
      ? (data.group.name ?? t('imChannel.unnamed'))
      : t('imChannel.groupRemoved')
    : null;
  return <TicketChannel source={source} large place={place} />;
}
