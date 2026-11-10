import { useTranslation } from '@nocobase/i18n/client';
import { MailIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { Button } from '#components/ui/button';
import { cn } from 'cn';

import { MailFailure } from './shared.js';
import { useTicketMail } from './ticket-mail.js';
import type { Delivery } from './types.js';
import { useMailReason } from './use-mail-reason.js';

/** The words for how a send went: sent, on its way, failed. */
function useDeliveryStatus(delivery: Delivery): string {
  const { t } = useTranslation();
  return t(`mail.delivery.${delivery.status}`, {
    defaultValue: t('mail.delivery.pending'),
  });
}

/**
 * Beside a reply's time, when it went by mail: an envelope and how far it got, and whom it was copied to. Red when it
 * failed; why, and the retry, are under the reply (`DeliveryProblem`).
 */
export function DeliveryStatus({
  delivery,
}: {
  readonly delivery: Delivery;
}): ReactElement | null {
  const { t } = useTranslation();
  const mail = useTicketMail();
  const status = useDeliveryStatus(delivery);
  if (!mail) return null;
  const failed = delivery.status === 'failed';
  const label = `${t('mail.sentByMail')} · ${status}`;
  return (
    <span
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex items-center gap-1 text-xs',
        failed ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      <MailIcon aria-hidden className='size-3.5' />
      <span aria-hidden>{status}</span>
      {mail.followers > 0 ? (
        <span aria-hidden>· {t('mail.sentCc', { count: mail.followers })}</span>
      ) : null}
    </span>
  );
}

/** Under a send that went wrong: why, whom the provider refused, and a retry for whoever may. Nothing otherwise. */
export function DeliveryProblem({
  delivery,
}: {
  readonly delivery: Delivery;
}): ReactElement | null {
  const { t } = useTranslation();
  const mailReason = useMailReason();
  const mail = useTicketMail();
  if (!mail) return null;
  const rejected = delivery.deliveryError?.rejectedRecipients ?? [];
  const retry = mail.canRetry && delivery.canRetry;
  if (
    !delivery.error &&
    !rejected.length &&
    !delivery.refreshUnavailable &&
    !retry
  )
    return null;
  return (
    <div className='flex flex-col items-start gap-1 text-xs'>
      {delivery.error ? (
        <span role='status' className='text-destructive'>
          {mailReason(delivery.error)}
        </span>
      ) : null}
      {rejected.length ? (
        <span className='text-destructive'>
          {t('mail.rejected', { addresses: rejected.join(', ') })}
        </span>
      ) : null}
      {delivery.refreshUnavailable ? (
        <span className='text-muted-foreground'>
          {t('mail.refreshUnavailable')}
        </span>
      ) : null}
      {retry ? (
        <Button
          size='xs'
          variant='outline'
          disabled={mail.busy}
          onClick={() => void mail.retry(delivery.id)}
        >
          {t('mail.retryDelivery')}
        </Button>
      ) : null}
    </div>
  );
}

/** The acknowledgement's line: what it is and how it went, and what went wrong if anything did. */
function AcknowledgementLine({
  delivery,
}: {
  readonly delivery: Delivery;
}): ReactElement {
  const { t } = useTranslation();
  const status = useDeliveryStatus(delivery);
  return (
    <div className='flex flex-col gap-1 text-xs'>
      <span
        className={
          delivery.status === 'failed'
            ? 'text-destructive'
            : 'text-muted-foreground'
        }
      >
        {t('mail.ackSent', { status })}
      </span>
      <DeliveryProblem delivery={delivery} />
    </div>
  );
}

/**
 * After the ticket's creation: the acknowledgement each new ticket from mail is sent, as an activity row of its own,
 * its mail icon in the column the activities' dots are in.
 */
export function AcknowledgementLines(): ReactElement | null {
  const mail = useTicketMail();
  if (!mail?.acknowledgements.length) return null;
  return (
    <>
      {mail.acknowledgements.map((delivery) => (
        <div key={delivery.id} className='flex items-start gap-2 text-xs'>
          {/* As an activity's dot: the line runs on from the row above (and to the next activity, which the
              timeline's list draws), the background hiding it around the icon. */}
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
                <MailIcon className='block size-3.5' />
              </span>
            </span>
          </span>
          <div className='min-w-0 flex-1 px-3'>
            <AcknowledgementLine delivery={delivery} />
          </div>
        </div>
      ))}
    </>
  );
}

/** Over the timeline of a ticket merged into another: replies belong there now. And what a retry could not do. */
export function TicketMailNotice(): ReactElement | null {
  const { t } = useTranslation();
  const mail = useTicketMail();
  if (!mail) return null;
  return (
    <>
      {mail.mergedIntoId ? (
        <p className='rounded-md bg-muted px-3 py-2 text-sm'>
          {t('mail.mergedHint')}{' '}
          <Link
            className='text-primary underline'
            to={`/tickets/everything/${encodeURIComponent(mail.mergedIntoId)}`}
          >
            {t('mail.openTarget')}
          </Link>
        </p>
      ) : null}
      <MailFailure error={mail.error} />
    </>
  );
}
