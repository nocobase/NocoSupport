import { useTranslation } from '@nocobase/i18n/client';
import { MailIcon, MergeIcon, RotateCwIcon } from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';
import { Link } from 'react-router';

import { Button } from '#components/ui/button';
import { SentenceGap } from '#components/sentence-gap';
import { cn } from 'cn';

import { RelativeTime } from '../relative-time.js';
import { SentTextHover } from '../tickets/detail/sent-text-hover.js';
import { useTicketFormat } from '../tickets/format.js';
import { MailFailure } from './shared.js';
import { useTicketMail } from './ticket-mail.js';
import type { Delivery } from './types.js';
import { useMailReason } from './use-mail-reason.js';
import { Hint } from '#components/hint';

/** The words for how a send went: sent, on its way, failed. */
function useDeliveryStatus(delivery: Delivery): string {
  const { t } = useTranslation();
  return t(`mail.delivery.${delivery.status}`, {
    defaultValue: t('mail.delivery.pending'),
  });
}

/** How long a send may wait to be handed to the mail provider, as it usually is within seconds, before a retry is offered. */
const RETRY_AFTER_MS = 60_000;

/**
 * Whether to offer sending again: once it failed, or when it is still not handed over a minute after it was made, rather
 * than in the moment after every send while it is on its way.
 */
function useRetryOffered(delivery: Delivery): boolean {
  const mail = useTicketMail();
  const allowed = Boolean(mail?.canRetry && delivery.canRetry);
  const made = new Date(delivery.createdAt).getTime();
  const [now, setNow] = useState(() => Date.now());
  const waiting =
    allowed && delivery.status !== 'failed' && now - made < RETRY_AFTER_MS;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.max(0, made + RETRY_AFTER_MS - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [waiting, made]);
  return allowed && !waiting;
}

/**
 * Beside a reply's time, when it went by mail: an envelope and how far it got, then sending it again when that is
 * offered. Red when it failed; why is under the reply (`DeliveryProblem`).
 */
export function DeliveryStatus({
  delivery,
}: {
  readonly delivery: Delivery;
}): ReactElement | null {
  const { t } = useTranslation();
  const mail = useTicketMail();
  const status = useDeliveryStatus(delivery);
  const retry = useRetryOffered(delivery);
  if (!mail) return null;
  const failed = delivery.status === 'failed';
  const label = `${t('mail.sentByMail')} · ${status}`;
  return (
    <span className='inline-flex items-center gap-1.5'>
      <Hint
        text={label}
        render={
          <span
            aria-label={label}
            className={cn(
              'inline-flex items-center gap-1 text-xs',
              failed ? 'text-destructive' : 'text-muted-foreground',
            )}
          />
        }
      >
        <MailIcon aria-hidden className='size-3.5' />
        <span aria-hidden>{status}</span>
      </Hint>
      {retry ? (
        <Button
          size='xs'
          variant='ghost'
          // In the primary colour, as the step that is due, whether the send failed or is still waiting.
          className='h-5 gap-1 px-1.5 text-xs text-primary hover:bg-primary/10 hover:text-primary'
          disabled={mail.busy}
          onClick={() => void mail.retry(delivery.id)}
        >
          <RotateCwIcon data-icon='inline-start' className='size-3' />
          {t('mail.retryDelivery')}
        </Button>
      ) : null}
    </span>
  );
}

/** Under a send that went wrong: why, and whom the provider refused; the retry is beside its status. Nothing otherwise. */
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
  if (!delivery.error && !rejected.length && !delivery.refreshUnavailable)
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
  const format = useTicketFormat();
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
        <SentTextHover text={delivery.text}>
          {t('mail.ackSent', { status })}
        </SentTextHover>
        {/* When it was made, after the words, as an activity's time is; nothing when that is not known. */}
        {delivery.createdAt &&
        !Number.isNaN(new Date(delivery.createdAt).getTime()) ? (
          <RelativeTime
            at={delivery.createdAt}
            full={format.fullDateTime(delivery.createdAt)}
            className='ml-2.5 whitespace-nowrap'
          />
        ) : null}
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
        // Close under the ticket's title, which it speaks of, rather than a timeline's gap below it; with the mark the
        // menu's Merge ticket has. In the warning's colours, as it stops a reply here: grey read as one more quiet line,
        // and blue as the customer's messages under it.
        <p className='-mt-2 flex items-start gap-2 rounded-md bg-(--status-warning-background) px-3 py-2 text-sm'>
          <MergeIcon
            aria-hidden='true'
            className='mt-[0.2em] size-4 shrink-0 text-(--status-warning)'
          />
          <span>
            {/* The ticket it went into by number, the number being the way there; an older server says no number. */}
            {mail.mergedIntoNumber === null ? (
              <>
                {t('mail.mergedHint')}
                <SentenceGap />
                <Link
                  className='text-primary hover:text-primary/80'
                  to={`/tickets/everything/${encodeURIComponent(mail.mergedIntoId)}`}
                >
                  {t('mail.openTarget')}
                </Link>
              </>
            ) : (
              <>
                {t('mail.mergedIntoBefore')}
                <Link
                  className='text-primary hover:text-primary/80'
                  to={`/tickets/everything/${encodeURIComponent(mail.mergedIntoId)}`}
                >
                  #{mail.mergedIntoNumber}
                </Link>
                {t('mail.mergedIntoAfter')}
              </>
            )}
          </span>
        </p>
      ) : null}
      <MailFailure error={mail.error} />
    </>
  );
}
