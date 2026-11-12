import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { TicketChannelIcon } from '../tickets/channel.js';
import { RetryButton } from './reply-mark.js';
import { RelativeTime } from '../relative-time.js';
import { SentTextHover } from '../tickets/detail/sent-text-hover.js';
import { useTicketFormat } from '../tickets/format.js';
import type { TicketSource } from '../tickets/types.js';

export interface AckDelivery {
  readonly id: string;
  readonly kind: string;
  readonly state: 'pending' | 'processing' | 'sent' | 'failed';
  /** Why it did not go, as the channel said it; `TOPIC_CLOSED` for a thread closed in the chat. */
  readonly error?: string | null;
  /** What it said in the chat. */
  readonly text?: string | null;
  readonly createdAt?: string;
  /** When the chat took it; null while it has not. */
  readonly sentAt?: string | null;
}

/**
 * The confirmation the bot posted where the customer asked, and how it went, after what they asked, as a mail's
 * acknowledgement shows. A failed one is sent again from beside it.
 */
export function ImAcknowledgementRows({
  acks,
  source,
  onRetry,
}: {
  readonly acks: readonly AckDelivery[];
  readonly source: TicketSource;
  /** Sends a failed one again, for who may handle the ticket. */
  readonly onRetry?: (deliveryId: string) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!acks.length) return null;
  return (
    <>
      {acks.map((delivery) => (
        <div key={delivery.id} className='flex items-start gap-2 text-xs'>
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
              <SentTextHover text={delivery.text}>
                {t('imChannel.ackLine', {
                  status: t(`imChannel.ackStatus.${delivery.state}`),
                })}
              </SentTextHover>
            </span>
            <AckTime at={delivery.sentAt || delivery.createdAt} />
            <RetryButton
              delivery={delivery}
              onRetry={onRetry ? () => onRetry(delivery.id) : undefined}
            />
          </div>
        </div>
      ))}
    </>
  );
}

/** When it went, or was made while it has not, after the words, as an activity's time is. */
function AckTime({
  at,
}: {
  readonly at: string | undefined;
}): ReactElement | null {
  const format = useTicketFormat();
  if (!at) return null;
  return (
    <RelativeTime
      at={at}
      full={format.fullDateTime(at)}
      className='ml-2.5 whitespace-nowrap text-muted-foreground'
    />
  );
}
