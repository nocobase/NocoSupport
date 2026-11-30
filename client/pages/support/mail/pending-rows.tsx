import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { PaperclipIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, type To } from 'react-router';

import { Skeleton } from '#components/ui/skeleton';
import { cn } from 'cn';

import { ROW_STACK, rowSkeletonClass, RULED_ROW } from '../list-row-styles.js';
import { RowTitles } from '../list-rows.js';
import type { PendingMail } from './types.js';
import { MailReasonBadge } from './reason-badge.js';
import { RelativeTime } from '../relative-time.js';
import { Hint } from '#components/hint';

// A pending mail on its list, laid out as the company list's rows: the subject and the start of the message, who
// wrote it, why it waits, and when it came. The whole row opens the mail through the subject's link, stretched over
// the row.

// The columns' widths, shared by the rows and the titles over them: the mail takes what is left. Each column's first
// line is the same size, its second line smaller and muted.
// Sender and mailbox show a name over an address and take the room; a reason is a short tag (the longest truncate,
// their whole text on hover), and a time a few words.
const SENDER_COLUMN = 'md:w-56 md:shrink-0';
const MAILBOX_COLUMN = 'md:w-56 md:shrink-0';
const REASON_COLUMN = 'md:w-44 md:shrink-0';
// Ignored mail's reason is one of two short tags.
// Ignored mail says why after when it came, then when and by whom it was set aside: on wide screens the reason moves
// past the received time.
const IGNORED_REASON_COLUMN = 'md:order-1 md:w-28 md:shrink-0';
const IGNORED_AT_COLUMN = 'md:order-2 md:w-24 md:shrink-0';
const RECEIVED_COLUMN = 'md:w-24 md:shrink-0';

/** One mail's row. */
export function PendingMailRow({
  mail,
  to,
}: {
  readonly mail: PendingMail;
  /** Where the row opens: the mail, or for processed mail its ticket; nothing when there is none. */
  readonly to: To | null;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const address = mail.from?.address ?? '';
  const sender = mail.from?.name?.trim() || address || t('mail.noSender');
  const named = Boolean(mail.from?.name?.trim());
  const received = mail.receivedAt ?? mail.createdAt;
  const ignored = mail.state === 'ignored';
  return (
    <li
      className={cn(
        RULED_ROW,
        // On a phone a grid rather than each part on lines of its own: the subject with when it came at its right, the
        // start of what it says across the whole row, then who wrote it, their address after their name, with why it
        // waits; the mailbox stays for wider screens. The middle column lets the subject run past the reason's tag, up
        // to the time alone.
        'max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto_auto] max-md:gap-x-3 max-md:gap-y-1',
        // The link's focus shows on the whole row it opens.
        'has-[[data-slot=pending-mail-link]:focus-visible]:ring-[3px] has-[[data-slot=pending-mail-link]:focus-visible]:ring-ring/50',
      )}
    >
      {/* The mail: its subject, and the start of what it says. */}
      <div className='flex min-w-0 flex-col gap-0.5 max-md:contents md:flex-1'>
        {/* The paperclip after the subject, as mail lists show it. */}
        <div className='flex min-w-0 items-center gap-1.5 max-md:col-span-2 max-md:col-start-1 max-md:row-start-1'>
          {to ? (
            <Link
              to={to}
              data-slot='pending-mail-link'
              className='truncate text-sm leading-snug font-medium outline-none after:absolute after:inset-0'
            >
              {mail.subject || t('mail.noSubject')}
            </Link>
          ) : (
            <span className='truncate text-sm leading-snug font-medium'>
              {mail.subject || t('mail.noSubject')}
            </span>
          )}
          {mail.hasAttachments ? (
            <PaperclipIcon
              aria-label={t('mail.attachments')}
              className='size-3.5 shrink-0 text-muted-foreground'
            />
          ) : null}
        </div>
        {mail.preview.trim() ? (
          <Hint
            text={mail.preview}
            render={
              <span className='truncate text-xs text-muted-foreground max-md:col-span-3 max-md:col-start-1 max-md:row-start-2' />
            }
          >
            {mail.preview}
          </Hint>
        ) : null}
      </div>
      {/* Who wrote it: their name over their address, or the address alone. */}
      <div
        className={cn(
          SENDER_COLUMN,
          'flex min-w-0 items-center max-md:col-start-1 max-md:row-start-3',
        )}
      >
        <span className='sr-only'>{t('mail.from')}</span>
        <div className='flex min-w-0 flex-col max-md:flex-row max-md:items-baseline max-md:gap-1.5'>
          <Hint
            text={sender}
            render={
              <span className='truncate text-sm leading-snug max-md:max-w-full max-md:shrink-0' />
            }
          >
            {sender}
          </Hint>
          {named ? (
            <Hint
              text={address}
              render={
                <span className='min-w-0 truncate text-xs text-muted-foreground' />
              }
            >
              {address}
            </Hint>
          ) : null}
        </div>
      </div>
      {/* The support mailbox it came to: its name over its address, as the sender is shown. */}
      <div
        className={cn(
          MAILBOX_COLUMN,
          'flex min-w-0 items-center max-md:hidden',
        )}
      >
        <span className='sr-only'>{t('mail.supportMailbox')}</span>
        {mail.mailbox ? (
          <div className='flex min-w-0 flex-col'>
            <Hint
              text={mail.mailbox.displayName || mail.mailbox.address}
              render={<span className='truncate text-sm leading-snug' />}
            >
              {mail.mailbox.displayName || mail.mailbox.address}
            </Hint>
            {mail.mailbox.displayName ? (
              <Hint
                text={mail.mailbox.address}
                render={
                  <span className='truncate text-xs text-muted-foreground' />
                }
              >
                {mail.mailbox.address}
              </Hint>
            ) : null}
          </div>
        ) : null}
      </div>
      <div
        className={cn(
          ignored ? IGNORED_REASON_COLUMN : REASON_COLUMN,
          'min-w-0',
          // On a phone a reason's tag, or a processed mail's ticket number with how it went in, sits at the sender's
          // right.
          'max-md:col-span-2 max-md:col-start-2 max-md:row-start-3 max-md:justify-self-end',
        )}
      >
        {/* Processed mail names the ticket it went into instead of why it waited. */}
        {mail.state === 'processed' ? (
          // On a phone, on the sender's line: how the mail went in, then the ticket's number alone, in one size.
          <div className='flex min-w-0 flex-col gap-0.5 max-md:flex-row max-md:items-baseline max-md:gap-1'>
            {mail.ticket ? (
              // Its own way to the ticket, over the row's link to the mail.
              <Link
                to={`/tickets/everything/${encodeURIComponent(mail.ticket.id)}`}
                className='relative z-10 block truncate text-sm hover:text-primary max-md:order-2 max-md:text-xs'
                title={`#${mail.ticket.number} ${mail.ticket.title}`}
                // Named in full where a phone shows its number alone.
                aria-label={`#${mail.ticket.number} ${mail.ticket.title}`}
              >
                <span className='text-muted-foreground tabular-nums'>
                  #{mail.ticket.number}
                </span>
                {/* Weighted as the mail's subject is in the first column. */}
                <span className='font-medium max-md:hidden'>
                  {' '}
                  {mail.ticket.title}
                </span>
              </Link>
            ) : (
              <span className='text-sm text-muted-foreground max-md:order-2 max-md:text-xs'>
                {t('mail.ticketGone')}
              </span>
            )}
            {/* How it went in: on its own, as a new ticket or into one, or by someone's hand. */}
            {mail.outcome ? (
              <span className='truncate text-xs text-muted-foreground max-md:order-1 max-md:shrink-0'>
                {mail.processedBy
                  ? t('mail.claimedBy', {
                      name: mail.processedBy.name || t('mail.someone'),
                    })
                  : t(
                      mail.outcome === 'created'
                        ? 'mail.autoCreated'
                        : 'mail.autoAdded',
                    )}
              </span>
            ) : null}
          </div>
        ) : (
          <MailReasonBadge mail={mail} />
        )}
      </div>
      <div
        className={cn(
          RECEIVED_COLUMN,
          'flex items-center text-xs whitespace-nowrap text-muted-foreground',
          'max-md:col-start-3 max-md:row-start-1 max-md:h-5 max-md:self-start max-md:justify-self-end',
        )}
      >
        <span>
          <span className='sr-only'>{t('mail.received')}</span>
          <RelativeTime
            className='relative z-10'
            at={received}
            full={new Date(received).toLocaleString(locale)}
          />
        </span>
      </div>
      {ignored ? (
        <div
          className={cn(
            IGNORED_AT_COLUMN,
            'flex min-w-0 flex-col justify-center text-xs whitespace-nowrap text-muted-foreground',
            // Not on a phone: the row keeps to three lines there, and the reason's tag says why it was set aside.
            'max-md:hidden',
          )}
        >
          {mail.ignoredAt ? (
            <span>
              <span className='sr-only'>{t('mail.ignoredAt')}</span>
              <RelativeTime
                className='relative z-10'
                at={mail.ignoredAt}
                full={new Date(mail.ignoredAt).toLocaleString(locale)}
              />
            </span>
          ) : null}
          {/* Who set it aside: a person by name, or the automatic filter or the ignored senders by themselves. Mail a
              person ignored before this was kept names nobody. */}
          {mail.ignoredBy?.name ||
          mail.reason === 'MAIL_FILTERED' ||
          mail.reason === 'MAIL_SENDER_IGNORED' ? (
            <span className='truncate'>
              {mail.ignoredBy?.name || t('mail.autoIgnored')}
            </span>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** The titles over the rows' parts, on wide screens where the parts sit side by side. */
export function PendingMailRowsHeader({
  view,
}: {
  /** Ignored mail has a last column of when it was ignored; processed mail names its ticket instead of a reason. */
  readonly view: 'pending' | 'ignored' | 'processed';
}): ReactElement {
  const { t } = useTranslation();
  return (
    <RowTitles>
      <span className='min-w-0 md:flex-1'>{t('mail.message')}</span>
      <span className={SENDER_COLUMN}>{t('mail.from')}</span>
      <span className={MAILBOX_COLUMN}>{t('mail.supportMailbox')}</span>
      <span
        className={view === 'ignored' ? IGNORED_REASON_COLUMN : REASON_COLUMN}
      >
        {t(
          view === 'processed'
            ? 'mail.ticket'
            : view === 'ignored'
              ? 'mail.ignoredReason'
              : 'mail.reason',
        )}
      </span>
      <span className={RECEIVED_COLUMN}>{t('mail.received')}</span>
      {view === 'ignored' ? (
        <span className={IGNORED_AT_COLUMN}>{t('mail.ignoredAt')}</span>
      ) : null}
    </RowTitles>
  );
}

/** The list's first load: rows shaped like the real ones. */
export function PendingMailRowsSkeleton({
  rows = 5,
}: {
  readonly rows?: number;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div role='status' aria-label={t('status.loading')} className={ROW_STACK}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={rowSkeletonClass()}>
          <div className='flex flex-col gap-1.5 md:flex-1'>
            <Skeleton className='h-4 w-48' />
            <Skeleton className='h-3 w-72' />
          </div>
          <div className={cn(SENDER_COLUMN, 'flex flex-col gap-1.5')}>
            <Skeleton className='h-3 w-24' />
            <Skeleton className='h-3 w-32' />
          </div>
          <div className={cn(MAILBOX_COLUMN, 'flex flex-col gap-1.5')}>
            <Skeleton className='h-3 w-24' />
            <Skeleton className='h-3 w-32' />
          </div>
          <Skeleton className={cn(REASON_COLUMN, 'h-5 rounded-md')} />
          <Skeleton className={cn(RECEIVED_COLUMN, 'h-3')} />
        </div>
      ))}
    </div>
  );
}

export { ROW_STACK } from '../list-row-styles.js';
