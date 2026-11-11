import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { useListData } from '#hooks/use-list-data';

import { TicketChannelIcon } from '../tickets/channel.js';
import type { TicketSource } from '../tickets/types.js';

interface AckDelivery {
  readonly id: string;
  readonly kind: string;
  readonly state: 'pending' | 'processing' | 'sent' | 'failed';
}

/**
 * After the creation of a ticket from a group or a chat: the confirmation the bot posted there, and how it went, as a
 * mail's acknowledgement shows under its ticket's creation. A failed one is sent again from the channel's card.
 */
export function ImAcknowledgementLines({
  ticketId,
  source,
}: {
  readonly ticketId: string;
  readonly source: TicketSource;
}): ReactElement | null {
  const { t } = useTranslation();
  const request = useListData<{ data: { deliveries: readonly AckDelivery[] } }>(
    `tickets/${encodeURIComponent(ticketId)}/imThread`,
  );
  const acks = (request.data?.data.deliveries ?? []).filter(
    (delivery) => delivery.kind === 'ack',
  );
  if (!acks.length) return null;
  return (
    <>
      {acks.map((delivery) => (
        <div key={delivery.id} className='flex items-start gap-2 text-xs'>
          {/* As an activity's dot: the line runs on from the creation above, the background hiding it around the
              channel's mark. */}
          <span
            aria-hidden
            className='relative w-8 shrink-0 self-stretch text-muted-foreground'
          >
            <span
              data-activity-rail=''
              className='absolute -top-1.5 bottom-[calc(100%-0.5lh)] inset-x-0 mx-auto w-px bg-muted-foreground/30'
            />
            <span className='relative flex h-[1lh] items-center justify-center'>
              <span className='rounded-full bg-background p-0.5'>
                <TicketChannelIcon
                  source={source}
                  colored
                  className='block size-3.5'
                />
              </span>
            </span>
          </span>
          <div className='min-w-0 flex-1 px-3'>
            <span
              className={
                delivery.state === 'failed'
                  ? 'text-destructive'
                  : 'text-muted-foreground'
              }
            >
              {t('imChannel.ackLine', {
                status: t(`imChannel.ackStatus.${delivery.state}`),
              })}
            </span>
          </div>
        </div>
      ))}
    </>
  );
}
