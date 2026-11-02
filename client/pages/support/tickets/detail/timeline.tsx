import { useTranslation } from '@nocobase/i18n/client';
import {
  HistoryIcon,
  LockIcon,
  MessageSquareIcon,
  ReplyIcon,
  SettingsIcon,
} from 'lucide-react';
import { type ReactElement, type ReactNode, useRef } from 'react';

import { LongText } from '#components/long-text';
import { Markdown } from '#components/markdown';
import { Badge } from '#components/ui/badge';
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';

import { EntryFiles } from '../../attachments/entry-files.js';
import type { AttachedFile } from '../../attachments/types.js';
import { LoadError } from '../../load-error.js';
import { useTicketFormat, type TicketFormat } from '../format.js';
import type { Entry, EntryRefs, TicketDetail } from '../types.js';
import { type OlderTimeline, useOlderEntries } from './older-entries.js';
import { activitySentences, type TimelineState } from './timeline-data.js';

/** The ticket's timeline: its description, then every entry, oldest first (design §3.4). */
export function Timeline({
  ticket,
  timeline,
}: {
  readonly ticket: TicketDetail;
  readonly timeline: TimelineState;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const { entries, refs } = timeline;
  const firstRef = useRef<HTMLLIElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const loadOlder = useOlderEntries(timeline, listRef, firstRef);

  if (timeline.error)
    return <LoadError error={timeline.error} onRetry={timeline.retry} />;
  if (!entries)
    return (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-3'
      >
        <Skeleton className='h-24 w-full' />
        <Skeleton className='h-5 w-2/3' />
        <Skeleton className='h-24 w-full' />
      </div>
    );

  const contactName = ticket.contact?.name ?? t('tickets.timeline.customer');
  return (
    <section
      aria-label={t('tickets.timeline.label')}
      className='flex flex-col gap-3'
    >
      <OlderEntriesButton timeline={timeline} onLoad={loadOlder} />
      <ol ref={listRef} className='flex flex-col gap-3'>
        {!timeline.hasMore &&
        (ticket.description?.trim() || ticket.descriptionFiles?.length) ? (
          <li ref={firstRef} tabIndex={-1} className='outline-none'>
            <MessageCard
              icon={<MessageSquareIcon />}
              label={t('tickets.timeline.description')}
              meta={[contactName]}
              at={ticket.createdAt}
              format={format}
              files={ticket.descriptionFiles}
            >
              {ticket.description ?? ''}
            </MessageCard>
          </li>
        ) : null}
        {entries.map((entry) => (
          <li
            key={entry.id}
            data-entry-id={entry.id}
            tabIndex={-1}
            className='outline-none'
          >
            <EntryItem
              entry={entry}
              refs={refs}
              ticket={ticket}
              contactName={contactName}
              format={format}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}

function EntryItem({
  entry,
  refs,
  ticket,
  contactName,
  format,
}: {
  readonly entry: Entry;
  readonly refs: EntryRefs;
  readonly ticket: TicketDetail;
  readonly contactName: string;
  readonly format: TicketFormat;
}): ReactElement {
  const { t } = useTranslation();
  const name =
    entry.actor?.name ??
    (entry.actorId ? refs.users[entry.actorId]?.name : undefined) ??
    (entry.actorType === 'system'
      ? t('tickets.timeline.system')
      : t('tickets.timeline.someone'));
  // A customer writing in the portal reads as one, in words (portal design §3.8).
  const customer = entry.actorType === 'customer';
  const actorName = customer
    ? t('tickets.activity.customerActor', { name })
    : name;
  if (entry.type === 'activity') {
    const resolvedByCustomer =
      customer &&
      entry.action === 'statusChanged' &&
      entry.changes?.some(
        (item) => item.field === 'status' && item.to === 'done',
      );
    const sentences = resolvedByCustomer
      ? [t('tickets.activity.customerResolved', { actor: actorName })]
      : activitySentences(entry, refs, actorName, t, format);
    return (
      <div className='flex items-start gap-2 px-1 text-sm text-muted-foreground'>
        <span className='mt-0.5 [&_svg]:size-4' aria-hidden='true'>
          {entry.actorType === 'system' ? <SettingsIcon /> : <HistoryIcon />}
        </span>
        <p className='min-w-0 flex-1 break-words'>
          {sentences.join(t('tickets.activity.separator'))}
          <span aria-hidden='true'> · </span>
          <time dateTime={entry.at} title={format.fullDateTime(entry.at)}>
            {format.dateTime(entry.at)}
          </time>
        </p>
      </div>
    );
  }
  if (entry.type === 'customerMessage')
    return (
      <MessageCard
        icon={<MessageSquareIcon />}
        label={t('tickets.timeline.customerMessage')}
        badge={customer ? t('tickets.timeline.customerBadge') : undefined}
        meta={[
          customer ? name : contactName,
          ...(entry.actorType === 'person'
            ? [t('tickets.timeline.recordedBy', { name: actorName })]
            : customer
              ? [t('tickets.timeline.customerSent')]
              : []),
        ]}
        at={entry.at}
        format={format}
        files={entry.files}
      >
        {entry.content ?? ''}
      </MessageCard>
    );
  if (entry.type === 'reply')
    return (
      <MessageCard
        icon={<ReplyIcon />}
        label={t('tickets.timeline.reply')}
        meta={[
          actorName,
          ticket.portalVisible
            ? t('tickets.timeline.replyPortal')
            : t('tickets.timeline.replyManual'),
        ]}
        at={entry.at}
        format={format}
        className='border-primary/20'
        files={entry.files}
      >
        {entry.content ?? ''}
      </MessageCard>
    );
  return (
    <MessageCard
      icon={<LockIcon />}
      label={t('tickets.timeline.note')}
      meta={[actorName, t('tickets.timeline.noteHint')]}
      at={entry.at}
      format={format}
      className='bg-muted'
      files={entry.files}
    >
      {entry.content ?? ''}
    </MessageCard>
  );
}

/** Load earlier entries; a failed load puts the error and its Retry in the button's place (design §3.4). */
export function OlderEntriesButton({
  timeline,
  onLoad,
  labels,
}: {
  readonly timeline: OlderTimeline;
  readonly onLoad: () => void;
  /** Other words for the same control, such as the customer portal's (portal design §4). */
  readonly labels?: {
    readonly older: string;
    readonly failed: string;
    readonly retry: string;
  };
}): ReactElement | null {
  const { t } = useTranslation();
  if (!timeline.hasMore) return null;
  return (
    <div className='flex flex-wrap items-center gap-2'>
      {timeline.olderError && !timeline.olderLoading ? (
        <span role='alert' className='text-sm text-destructive'>
          {labels?.failed ?? t('tickets.timeline.olderFailed')}
        </span>
      ) : null}
      <Button
        variant='outline'
        size='sm'
        // Keeps focus on the button while it loads, so a failure's Retry is where the person already is.
        focusableWhenDisabled
        disabled={timeline.olderLoading}
        onClick={onLoad}
      >
        {timeline.olderLoading ? <Spinner data-icon='inline-start' /> : null}
        {timeline.olderError && !timeline.olderLoading
          ? (labels?.retry ?? t('status.retry'))
          : (labels?.older ?? t('tickets.timeline.older'))}
      </Button>
    </div>
  );
}

export function MessageCard({
  icon,
  label,
  badge,
  meta,
  at,
  format,
  className,
  children,
  files,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  /** A short marker after the label, in words, such as Customer on a message a customer wrote in the portal. */
  readonly badge?: string;
  readonly meta: readonly string[];
  readonly at: string;
  readonly format: TicketFormat;
  readonly className?: string;
  readonly children: string;
  /** Sent with it, under the text (attachments design §3.3). */
  readonly files?: readonly AttachedFile[];
}): ReactElement {
  return (
    <article
      className={cn(
        'flex flex-col gap-2 rounded-lg border bg-card p-4',
        className,
      )}
    >
      <header className='flex flex-wrap items-center gap-x-2 gap-y-1 text-sm'>
        <span className='inline-flex items-center gap-1.5 font-medium [&_svg]:size-4'>
          {icon}
          {label}
        </span>
        {badge ? (
          <Badge variant='outline' data-size='sm'>
            {badge}
          </Badge>
        ) : null}
        {meta.map((item) => (
          <span key={item} className='text-muted-foreground'>
            · {item}
          </span>
        ))}
        <time
          dateTime={at}
          title={format.fullDateTime(at)}
          className='ml-auto text-xs text-muted-foreground'
        >
          {format.dateTime(at)}
        </time>
      </header>
      {children.trim() ? (
        <LongText lines={5}>
          <Markdown>{children}</Markdown>
        </LongText>
      ) : null}
      <EntryFiles files={files} />
    </article>
  );
}
