import { useLocale, useTranslation } from '@nocobase/i18n/client';
import {
  type ReactElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useOutletContext } from 'react-router';
import { useCan } from '@nocobase/app-plugin-authorization/client';

import { StatusBadge } from '#components/status-badge';
import { cn } from 'cn';

import { PriorityIcon, TagBadge } from '../../badges.js';
import { CompanyLogo } from '../../companies/company-logo.js';
import { TicketChannel } from '../channel.js';
import { useTicketFormat } from '../format.js';
import { SlaResultTag, SummarySlaTag } from '../sla-tag.js';
import type {
  QueueMore,
  QueueTools,
  TicketsOutletContext,
  TicketSummary,
} from '../types.js';
import { useLiveSummarySla } from './live-sla.js';
import { QueueBar, QueueFoot } from './queue-bar.js';
import { QueueOwner, QueueOwnerPicker } from './queue-owner.js';
import { RelativeTime } from '../../relative-time.js';

/** Whether a row is wholly shown in the nearest box that scrolls it; with nothing laid out, it is not. */
function inSight(row: Element): boolean {
  let box = row.parentElement;
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY))
    box = box.parentElement;
  const view = (box ?? document.documentElement).getBoundingClientRect();
  const own = row.getBoundingClientRect();
  return view.height > 0 && own.top >= view.top && own.bottom <= view.bottom;
}

/** How far the list loads on its own looking for the open ticket: ten pages of the lists' usual size. */
const SEEK_LIMIT = 200;

/**
 * The tickets of the list the ticket was opened from, beside its page, as Plain and Chatwoot keep the inbox beside a
 * conversation: the same view, filters, order and page, the open ticket marked. A click opens another in its place.
 * With no ticket open (`currentId` left out) it is the list itself, which hands it its tools.
 */
export function TicketQueue({
  tickets,
  currentId,
  tools,
  more,
  onOwnerChanged,
}: {
  readonly tickets: readonly TicketSummary[];
  readonly currentId?: string;
  readonly tools?: QueueTools;
  readonly more?: QueueMore;
  /** With this, whoever may assign tickets changes a row's owner in place. */
  readonly onOwnerChanged?: (ticketId: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const assign = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'assign',
  });
  const location = useLocation();
  const format = useTicketFormat();
  const parent = useOutletContext<Partial<TicketsOutletContext> | undefined>();
  const shownTools = tools ?? parent?.queueTools;
  const shownMore = more ?? parent?.queueMore;
  const beside = currentId !== undefined;
  // The open ticket brought into view once, when it opens or first appears in the list, as when it was opened from
  // somewhere else and sits further down; later reloads and the person's own scrolling are left alone.
  const navRef = useRef<HTMLElement>(null);
  const shownRef = useRef<string | undefined>(undefined);
  const listed =
    currentId !== undefined &&
    tickets.some((ticket) => ticket.id === currentId);
  // Opened from elsewhere, the ticket may sit beyond the pages loaded: the next ones load until it is there, as far as
  // SEEK_LIMIT rows, since a ticket the list's filters leave out is never found.
  const seeking =
    beside &&
    !listed &&
    tickets.length < SEEK_LIMIT &&
    Boolean(shownMore?.hasMore && !shownMore.loading && !shownMore.failed);
  useEffect(() => {
    if (seeking) shownMore?.load();
  }, [seeking, shownMore]);
  useLayoutEffect(() => {
    if (!listed || shownRef.current === currentId) return;
    shownRef.current = currentId;
    const row = navRef.current?.querySelector('[aria-current="page"]');
    // Out of sight, it comes to the middle of the list rather than its edge; in sight, as when it was clicked there,
    // the list stays where it is.
    if (row && !inSight(row)) row.scrollIntoView?.({ block: 'center' });
  }, [currentId, listed]);
  return (
    <nav ref={navRef} aria-label={t('tickets.title')}>
      {shownTools ? (
        <QueueBar tools={shownTools} currentId={currentId} />
      ) : null}
      {tickets.length === 0 ? (
        <p className='px-4 py-6 text-center text-sm text-muted-foreground'>
          {t('tickets.queue.empty')}
        </p>
      ) : null}
      <ul className='flex flex-col'>
        {tickets.map((ticket) => {
          const current = ticket.id === currentId;
          const company = ticket.company
            ? ticket.company.shortName || ticket.company.name
            : null;
          return (
            <li key={ticket.id} className='group/row relative'>
              <Link
                // A sibling of this ticket's route, under the list it came from, with its filters.
                to={{
                  pathname: `${beside ? '../' : ''}${encodeURIComponent(ticket.id)}`,
                  search: location.search,
                }}
                relative='route'
                // In place of the open ticket: Back does not go through each ticket looked at.
                replace={beside}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex flex-col gap-1 border-b px-4 py-3 text-sm transition-colors outline-none group-hover/row:bg-hover focus-visible:bg-hover',
                  current &&
                    'bg-primary/10 shadow-[inset_3px_0_0_var(--primary)] group-hover/row:bg-primary/10',
                )}
              >
                <span className='flex min-w-0 items-center gap-1 text-xs text-muted-foreground'>
                  <span className='shrink-0 tabular-nums'>
                    {t('tickets.number', { number: ticket.number })}
                  </span>
                  {/* As the ticket's bar has them: the channel's mark close after the number, the company after a dot. */}
                  <span className='ml-0.5 inline-flex shrink-0'>
                    <TicketChannel
                      source={ticket.source}
                      inLink
                      place={ticket.channelPlace}
                    />
                  </span>
                  {ticket.company ? (
                    <>
                      <span
                        aria-hidden
                        className='mx-0.5 text-muted-foreground/60'
                      >
                        ·
                      </span>
                      <CompanyLogo
                        company={ticket.company}
                        size='sm'
                        className='size-4 [&_svg]:size-3'
                      />
                      <span className='truncate'>{company}</span>
                    </>
                  ) : null}
                  <RelativeTime
                    at={ticket.updatedAt}
                    full={new Date(ticket.updatedAt).toLocaleString(locale)}
                    className='ml-auto shrink-0 pl-2 whitespace-nowrap'
                  />
                </span>
                <span
                  className={cn(
                    'min-w-0 truncate',
                    current ? 'font-semibold' : 'font-medium',
                  )}
                >
                  {ticket.title}
                </span>
                {ticket.tags.length > 0 ? (
                  <QueueTags tags={ticket.tags} />
                ) : null}
                <span className='flex min-h-5.5 min-w-0 items-center gap-1.5 text-xs text-muted-foreground'>
                  <PriorityIcon
                    priority={ticket.priority}
                    className='size-3.5'
                  />
                  <span className='truncate'>
                    {ticket.substatus
                      ? format.substatusName(ticket.substatus)
                      : t(`tickets.status.${ticket.status}`)}
                  </span>
                  {ticket.awaitingReply ? (
                    <StatusBadge tone='info' size='sm' className='shrink-0'>
                      {t('tickets.marks.awaitingReply')}
                    </StatusBadge>
                  ) : null}
                  {ticket.hasOpenWork ? (
                    <StatusBadge
                      size='sm'
                      // Its own colour beside Awaiting reply's blue and the SLA's amber and red: waiting on the team.
                      className='shrink-0 bg-tag-teal/15 text-tag-teal'
                      title={t('tickets.marks.openWorkHint')}
                    >
                      {t('tickets.marks.openWork')}
                    </StatusBadge>
                  ) : null}
                  <span className='ml-auto flex shrink-0 items-center gap-1.5'>
                    {ticket.status !== 'done' ? (
                      <QueueSlaTag sla={ticket.sla} />
                    ) : ticket.sla.status !== 'none' ? (
                      <SlaResultTag
                        status={ticket.sla.status}
                        named
                        size='sm'
                      />
                    ) : null}
                    {onOwnerChanged && assign.can ? (
                      // Its room: the picker lies over it, outside the link, which cannot hold a button.
                      <span className='size-5' />
                    ) : (
                      <QueueOwner owner={ticket.owner} />
                    )}
                  </span>
                </span>
              </Link>
              {onOwnerChanged && assign.can ? (
                // Up from the row's foot by its padding and the link's bottom border, then centred as what it lies over: the
                // line is as tall as a small badge (`min-h-5.5`), a quarter of a unit more each way than the avatar's `size-5`.
                <span className='absolute right-4 bottom-[calc(var(--spacing)*3.25+1px)] flex'>
                  <QueueOwnerPicker
                    ticket={ticket}
                    onChanged={onOwnerChanged}
                  />
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {shownMore ? <QueueFoot more={shownMore} /> : null}
    </nav>
  );
}

// `gap-2.5` between the tags and the room kept for "+N", in spacing units as a density preset scales them.
const TAG_GAP = 'calc(var(--spacing) * 2.5)';
const MORE_TAGS_ROOM = 'calc(var(--spacing) * 7)';

/** How many of the row's tags fit, and "+N" for the rest: a measured copy of them all, unseen, says how wide each is. */
function QueueTags({
  tags,
}: {
  readonly tags: TicketSummary['tags'];
}): ReactElement {
  const { t } = useTranslation();
  const rowRef = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState(tags.length);
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row || typeof ResizeObserver === 'undefined') return;
    const measure = (): void => {
      const measured = row.lastElementChild;
      if (!measured || row.clientWidth === 0) return;
      const style = getComputedStyle(measured);
      const gap = Number.parseFloat(style.columnGap) || 0;
      const room = Number.parseFloat(style.paddingRight) || 0;
      const widths = Array.from(
        measured.children,
        (tag) => tag.getBoundingClientRect().width,
      );
      const needs = (count: number): number =>
        widths.slice(0, count).reduce((sum, width) => sum + width + gap, -gap) +
        (count < widths.length ? gap + room : 0);
      let count = widths.length;
      while (count > 1 && needs(count) > row.clientWidth) count -= 1;
      setFit(count);
    };
    // Measured now as well: an observer only reports once the page is being drawn, which a background tab is not.
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [tags]);
  const rest = tags.slice(fit);
  return (
    <span
      ref={rowRef}
      className='relative flex min-w-0 items-center gap-2.5 overflow-hidden text-muted-foreground'
    >
      {tags.slice(0, fit).map((tag) => (
        <TagBadge key={tag.id} tag={tag} />
      ))}
      {rest.length > 0 ? (
        <span
          className='shrink-0 text-xs'
          title={rest
            .map((tag) => tag.name)
            .join(t('tickets.activity.separator'))}
        >
          +{rest.length}
        </span>
      ) : null}
      <span
        aria-hidden='true'
        style={{ columnGap: TAG_GAP, paddingRight: MORE_TAGS_ROOM }}
        className='invisible absolute top-0 left-0 flex w-max'
      >
        {tags.map((tag) => (
          <TagBadge key={tag.id} tag={tag} />
        ))}
      </span>
    </span>
  );
}

/** Of an open ticket, what needs someone soon, and nothing else; the rest of its line gives way to it. */
function QueueSlaTag({
  sla: read,
}: {
  readonly sla: TicketSummary['sla'];
}): ReactElement | null {
  const sla = useLiveSummarySla(read);
  if (sla.status !== 'warning' && sla.status !== 'breached') return null;
  return <SummarySlaTag read={read} sla={sla} size='sm' />;
}
