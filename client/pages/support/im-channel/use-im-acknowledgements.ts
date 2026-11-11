import { useListData } from '#hooks/use-list-data';

import type { TicketSource } from '../tickets/types.js';
import type { AckDelivery } from './acknowledgement-lines.js';

// The channels whose bot confirms a new ticket where the customer asked.
const IM_SOURCES: ReadonlySet<string> = new Set([
  'feishu',
  'slack',
  'whatsapp',
  'discord',
  'teams',
  'wechat',
]);

/** The confirmations a ticket from a group or a chat was sent there; none for any other ticket. */
export function useImAcknowledgements(
  ticketId: string,
  source: TicketSource,
): readonly AckDelivery[] {
  const request = useListData<{ data: { deliveries: readonly AckDelivery[] } }>(
    `tickets/${encodeURIComponent(ticketId)}/imThread`,
    { active: IM_SOURCES.has(source) },
  );
  return IM_SOURCES.has(source)
    ? (request.data?.data.deliveries ?? []).filter(
        (delivery) => delivery.kind === 'ack',
      )
    : [];
}
