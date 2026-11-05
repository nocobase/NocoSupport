import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useLayoutEffect, useRef, useState } from 'react';
import { UserRoundIcon } from 'lucide-react';
import { Link, useLocation, useOutletContext } from 'react-router';

import { StatusBadge } from '#components/status-badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';

import { PriorityIcon, TagBadge } from '../../badges.js';
import { CompanyLogo } from '../../companies/company-logo.js';
import { TicketChannel } from '../channel.js';
import { InitialAvatar } from '../../initial-avatar.js';
import { relativeTime } from '../../list-row-styles.js';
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
}: {
  readonly tickets: readonly TicketSummary[];
  readonly currentId?: string;
  readonly tools?: QueueTools;
  readonly more?: QueueMore;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const location = useLocation();
  const format = useTicketFormat();
  const parent = useOutletContext<Partial<TicketsOutletContext> | undefined>();
  const shownTools = tools ?? parent?.queueTools;
  const shownMore = more ?? parent?.queueMore;
  const beside = currentId !== undefined;
  return (
    <nav aria-label={t('tickets.title')}>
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
            <li key={ticket.id}>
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
                  'flex flex-col gap-1 border-b px-4 py-3 text-sm transition-colors outline-none hover:bg-hover focus-visible:bg-hover',
                  current &&
                    'bg-primary/10 shadow-[inset_3px_0_0_var(--primary)] hover:bg-primary/10',
                )}
              >
                <span className='flex min-w-0 items-center gap-1 text-xs text-muted-foreground'>
                  <span className='shrink-0 tabular-nums'>
                    {t('tickets.number', { number: ticket.number })}
                  </span>
                  <span className='mr-1 ml-0.5 inline-flex shrink-0'>
                    <TicketChannel source={ticket.source} inLink />
                  </span>
                  {ticket.company ? (
                    <>
                      <CompanyLogo
                        company={ticket.company}
                        size='sm'
                        className='size-4 [&_svg]:size-3'
                      />
                      <span className='truncate'>{company}</span>
                    </>
                  ) : null}
                  <span
                    className='ml-auto shrink-0 pl-2 whitespace-nowrap'
                    title={new Date(ticket.updatedAt).toLocaleString(locale)}
                  >
                    {relativeTime(ticket.updatedAt, locale)}
                  </span>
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
                <span className='flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground'>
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
                      className='shrink-0'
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
                    <QueueOwner owner={ticket.owner} />
                  </span>
                </span>
              </Link>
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

/** Who owns the ticket, by avatar: a dashed circle when nobody does. A hover says which. */
function QueueOwner({
  owner,
}: {
  readonly owner: TicketSummary['owner'];
}): ReactElement {
  const { t } = useTranslation();
  const name = owner?.name ?? t('tickets.unassigned');
  return (
    <Tooltip>
      <TooltipTrigger render={<span className='flex' />}>
        <span className='sr-only'>{name}</span>
        {owner ? (
          <InitialAvatar
            id={owner.id}
            name={owner.name}
            size='sm'
            className='data-[size=sm]:size-5 [&_[data-slot=avatar-fallback]]:text-[0.625rem]'
          />
        ) : (
          <span
            aria-hidden='true'
            className='flex size-5 items-center justify-center rounded-full border border-dashed border-muted-foreground/40 [&_svg]:size-3'
          >
            <UserRoundIcon />
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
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
