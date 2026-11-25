import { useTranslation } from '@nocobase/i18n/client';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { type ReactElement, useEffect } from 'react';
import { Link, useLocation, useOutletContext } from 'react-router';

import { Button } from '#components/ui/button';

import type { TicketsOutletContext } from '../types.js';

/**
 * On a phone, where the list is not beside the ticket: the previous and next tickets of the list it was opened from,
 * with the ticket's place in it, as the list beside it on a wide screen offers them. It reads the rows that list holds
 * (`queue`), and the next page of them when the last one loaded is open. A ticket opened from elsewhere, or not among
 * those rows, has nothing here.
 */
export function TicketStepper({
  ticketId,
  position = true,
}: {
  readonly ticketId: string;
  /** Whether "3 / 26" shows; without it, only assistive technology is told the ticket's place. */
  readonly position?: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  const location = useLocation();
  const parent = useOutletContext<Partial<TicketsOutletContext> | undefined>();
  const queue = parent?.queue;
  const more = parent?.queueMore;
  const index = queue?.findIndex((ticket) => ticket.id === ticketId) ?? -1;
  const atEnd = queue !== undefined && index === queue.length - 1;
  // The last ticket loaded is open: the next page comes, so Next has somewhere to go.
  const loadMore =
    atEnd && Boolean(more?.hasMore && !more.loading && !more.failed);
  useEffect(() => {
    if (loadMore) more?.load();
  }, [loadMore, more]);
  if (!queue || index < 0) return null;
  const total = Math.max(parent?.queueTools?.total ?? queue.length, index + 1);
  const previous = queue[index - 1];
  const next = queue[index + 1];
  // A sibling of this ticket's route, under the list, with its filters; in place of this one, as the list beside it does.
  const step = (id: string, label: string, icon: ReactElement) => (
    <Button
      variant='ghost'
      size='icon-sm'
      aria-label={label}
      nativeButton={false}
      render={
        <Link
          to={{
            pathname: `../${encodeURIComponent(id)}`,
            search: location.search,
          }}
          relative='route'
          replace
        />
      }
    >
      {icon}
    </Button>
  );
  const disabled = (label: string, icon: ReactElement) => (
    <Button variant='ghost' size='icon-sm' aria-label={label} disabled>
      {icon}
    </Button>
  );
  const previousLabel = t('tickets.queue.previous');
  const nextLabel = t('tickets.queue.next');
  return (
    <nav
      aria-label={t('tickets.queue.stepper')}
      className='flex min-w-0 items-center'
    >
      {previous
        ? step(previous.id, previousLabel, <ChevronLeftIcon />)
        : disabled(previousLabel, <ChevronLeftIcon />)}
      {next
        ? step(next.id, nextLabel, <ChevronRightIcon />)
        : disabled(nextLabel, <ChevronRightIcon />)}
      {position ? (
        <span
          aria-hidden
          className='ml-1 truncate text-sm text-muted-foreground tabular-nums'
        >
          {t('tickets.queue.position', { index: index + 1, total })}
        </span>
      ) : null}
      <span className='sr-only'>
        {t('tickets.queue.positionLabel', { index: index + 1, total })}
      </span>
    </nav>
  );
}
