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
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';

import { EntryFiles } from '../../attachments/entry-files.js';
import { EntryMarkdown } from '../../attachments/entry-markdown.js';
import {
  filesOutsideText,
  hasInlineFiles,
} from '../../attachments/inline-files.js';
import { InitialAvatar } from '../../initial-avatar.js';
import { RelativeTime } from '../../relative-time.js';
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
  const opensWithDescription =
    !timeline.hasMore &&
    Boolean(ticket.description?.trim() || ticket.descriptionFiles?.length);
  // A customer's own submission is already told by their description, with their name and the time. A colleague's stays:
  // the description reads as the customer's, so that line is the only one saying who wrote it down.
  const isCreated = (entry: Entry) =>
    entry.type === 'activity' && entry.action === 'created';
  const shown = opensWithDescription
    ? entries.filter(
        (entry) => !(isCreated(entry) && entry.actorType === 'customer'),
      )
    : entries;
  // They share a moment, and the ticket has to exist before it can say anything: its creation comes first.
  const opening = opensWithDescription ? shown.filter(isCreated) : [];
  const entryItem = (entry: Entry) => (
    <li
      key={entry.id}
      data-entry-id={entry.id}
      tabIndex={-1}
      className='flex flex-col outline-none'
    >
      <EntryItem
        entry={entry}
        refs={refs}
        ticket={ticket}
        contactName={contactName}
        format={format}
      />
    </li>
  );
  return (
    <section
      aria-label={t('tickets.timeline.label')}
      className='flex flex-col gap-3'
    >
      <OlderEntriesButton timeline={timeline} onLoad={loadOlder} />
      <ol ref={listRef} className='flex flex-col gap-3'>
        {opening.map(entryItem)}
        {opensWithDescription ? (
          <li
            ref={firstRef}
            tabIndex={-1}
            className='flex flex-col outline-none'
          >
            <MessageCard
              icon={<MessageSquareIcon />}
              label={t('tickets.timeline.description')}
              meta={[]}
              at={ticket.createdAt}
              format={format}
              speaker={{
                side: 'customer',
                id: ticket.contact?.id ?? ticket.id,
                name: contactName,
              }}
              files={ticket.descriptionFiles}
            >
              {ticket.description ?? ''}
            </MessageCard>
          </li>
        ) : null}
        {shown.filter((entry) => !opening.includes(entry)).map(entryItem)}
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
      // What happened to the ticket, between the messages rather than said by either side.
      <div className='flex items-start justify-center gap-1.5 px-4 text-xs text-muted-foreground'>
        <span
          className='flex h-[1lh] shrink-0 items-center [&_svg]:size-3.5'
          aria-hidden='true'
        >
          {entry.actorType === 'system' ? <SettingsIcon /> : <HistoryIcon />}
        </span>
        <p className='min-w-0 break-words'>
          {sentences.join(t('tickets.activity.separator'))}
          <span aria-hidden='true'> · </span>
          <RelativeTime at={entry.at} full={format.fullDateTime(entry.at)} />
        </p>
      </div>
    );
  }
  if (entry.type === 'customerMessage')
    return (
      <MessageCard
        icon={<MessageSquareIcon />}
        label={t('tickets.timeline.customerMessage')}
        meta={[
          ...(entry.actorType === 'person'
            ? [t('tickets.timeline.recordedBy', { name: actorName })]
            : customer
              ? [t('tickets.timeline.customerSent')]
              : []),
        ]}
        at={entry.at}
        format={format}
        speaker={{
          side: 'customer',
          // The contact's own colour whichever way the message came; another customer of the company by their account.
          id:
            (customer && name !== contactName
              ? entry.actorId
              : ticket.contact?.id) ?? entry.id,
          name: customer ? name : contactName,
        }}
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
          ticket.portalVisible
            ? t('tickets.timeline.replyPortal')
            : t('tickets.timeline.replyManual'),
        ]}
        at={entry.at}
        format={format}
        speaker={{ side: 'staff', id: entry.actorId ?? entry.id, name }}
        files={entry.files}
      >
        {entry.content ?? ''}
      </MessageCard>
    );
  return (
    <MessageCard
      icon={<LockIcon />}
      label={t('tickets.timeline.note')}
      meta={[t('tickets.timeline.noteHint')]}
      at={entry.at}
      format={format}
      speaker={{ side: 'note', id: entry.actorId ?? entry.id, name }}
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

// The ticket's conversation as a chat: the customer's words on the left, the team's on the right, and a note, which the
// customer never sees, on the team's side in the colour that says so.
const SIDES = {
  customer: {
    row: '',
    bubble: 'rounded-tl-sm bg-sidebar',
  },
  staff: {
    row: 'flex-row-reverse',
    bubble: 'rounded-tr-sm bg-primary/10',
  },
  note: {
    row: 'flex-row-reverse',
    bubble: 'rounded-tr-sm bg-(--status-warning-background)',
  },
} as const;

export function MessageCard({
  icon,
  label,
  meta,
  at,
  format,
  className,
  speaker,
  children,
  files,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly meta: readonly string[];
  readonly at: string;
  readonly format: TicketFormat;
  readonly className?: string;
  /** Who says it, as a bubble on their side beside their avatar; without it, a card across the column (a task's timeline). */
  readonly speaker?: {
    readonly side: keyof typeof SIDES;
    readonly id: string;
    readonly name: string;
    /** Whose initial the avatar shows, where the name above says more than the person's name. */
    readonly avatarName?: string;
  };
  readonly children: string;
  /** Sent with it, under the text (attachments design §3.3). */
  readonly files?: readonly AttachedFile[];
}): ReactElement {
  const card = (
    <article
      aria-label={speaker ? label : undefined}
      className={cn(
        'flex min-w-0 flex-col gap-2 p-4',
        speaker
          ? cn('flex-1 rounded-2xl', SIDES[speaker.side].bubble)
          : 'rounded-lg border bg-card',
        className,
      )}
    >
      <header className='flex flex-wrap items-center gap-x-2 gap-y-1 text-sm'>
        {/* A bubble is headed by who said it, as in any chat, its side and colour saying what kind it is; a note's lock
            says it stays inside the team. */}
        <span className='inline-flex items-center gap-1.5 font-medium [&_svg]:size-4'>
          {!speaker || speaker.side === 'note' ? icon : null}
          {speaker ? speaker.name : label}
        </span>
        {meta.map((item) => (
          <span key={item} className='text-muted-foreground'>
            · {item}
          </span>
        ))}
        <RelativeTime
          at={at}
          full={format.fullDateTime(at)}
          className='ml-auto text-xs text-muted-foreground'
        />
      </header>
      {children.trim() ? (
        // Files in the text are not cut off with it: it stands whole around them.
        hasInlineFiles(children) ? (
          <EntryMarkdown files={files}>{children}</EntryMarkdown>
        ) : (
          <LongText lines={5}>
            <EntryMarkdown files={files}>{children}</EntryMarkdown>
          </LongText>
        )
      ) : null}
      {/* What the text shows is not listed again. */}
      <EntryFiles files={filesOutsideText(files, children)} />
    </article>
  );
  if (!speaker) return card;
  return (
    <div
      className={cn(
        // The whole column: which side the avatar and the sharp corner are on says whose message it is.
        'flex items-start gap-2',
        SIDES[speaker.side].row,
      )}
    >
      <InitialAvatar
        id={speaker.id}
        name={speaker.avatarName ?? speaker.name}
        className='shrink-0'
      />
      {card}
    </div>
  );
}
