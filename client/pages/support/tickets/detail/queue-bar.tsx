import { preloadNewTicket } from '../preload-new-ticket.js';
import { useTranslation } from '@nocobase/i18n/client';
import { ArrowDownUpIcon, ChevronDownIcon, SquarePlusIcon } from 'lucide-react';
import { type ReactElement, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router';

import { AppliedFilters, FilterMenu } from '#components/filter-menu';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';

import { SubstatusIcon } from '../substatus-icon.js';
import { TICKET_STATUSES, type TicketStatusSlug } from '../ticket-statuses.js';
import {
  OWN_SCOPES,
  type OwnScope,
  QUEUE_SORTS,
  type QueueMore,
  type QueueTools,
  type TicketView,
} from '../types.js';

/** The views All tickets and its sub-menu open in the sidebar (`client/lib/navigation-transform.ts`). */
const MENU_VIEWS: readonly TicketView[] = [
  'everything',
  'unassigned',
  'awaitingReply',
];
/** What narrows the viewer's own tickets: nobody's, or everybody's, are not among them. */
const OWN_MENU: readonly (OwnScope | TicketView)[] = [
  'unfinished',
  'awaitingReply',
  'done',
  'all',
];
const SCOPE_PREFIX = 'scope:';
const MENU_SLA_VIEWS: readonly TicketView[] = ['breached', 'warning'];
const STATUS_PREFIX = 'status:';

/** What the queue shows and in what order: the list's own view, filters and sort, which its URL holds. */
export function QueueBar({
  tools,
  currentId,
}: {
  readonly tools: QueueTools;
  /** The open ticket, if one is: the list's own header has New ticket when none is. */
  readonly currentId?: string;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { dimensions, keyword, onClearFilters } = tools;
  const anyApplied =
    Boolean(keyword.applied) || dimensions.some((item) => item.value);
  // The sidebar's list, its tags left out: a status is every ticket in it.
  const shownStatus = TICKET_STATUSES.find(
    ({ key }) =>
      tools.view === (tools.ownOnly ? 'mine' : 'everything') &&
      key === tools.shownStatus,
  );
  return (
    <div className='sticky top-0 z-10 border-b bg-background px-2 py-2'>
      <div className='flex min-w-0 items-center gap-1'>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant='ghost'
                size='sm'
                className='min-w-0 hover:bg-tint aria-expanded:bg-tint'
                aria-label={t('tickets.queue.view')}
              />
            }
          >
            <span className='truncate'>
              {shownStatus
                ? t(`tickets.substatus.${shownStatus.key}`)
                : tools.ownScope
                  ? t(`myTickets.scopes.${tools.ownScope}`)
                  : t(`tickets.views.${tools.view}`)}
            </span>
            {tools.total !== undefined ? (
              <span className='font-normal text-muted-foreground tabular-nums'>
                {tools.total}
              </span>
            ) : null}
            <ChevronDownIcon data-icon='inline-end' />
          </DropdownMenuTrigger>
          <DropdownMenuContent align='start' className='w-auto min-w-36'>
            <DropdownMenuRadioGroup
              value={
                shownStatus
                  ? `${STATUS_PREFIX}${shownStatus.slug}`
                  : tools.ownScope
                    ? `${SCOPE_PREFIX}${tools.ownScope}`
                    : tools.view
              }
              onValueChange={(value: string) => {
                const target = value.startsWith(STATUS_PREFIX)
                  ? tools.statusTarget(
                      value.slice(STATUS_PREFIX.length) as TicketStatusSlug,
                    )
                  : value.startsWith(SCOPE_PREFIX)
                    ? tools.scopeTarget!(
                        value.slice(SCOPE_PREFIX.length) as OwnScope,
                      )
                    : tools.viewTarget(value as TicketView);
                // The open ticket stays, whichever list stands beside it, and Back does not return to the other view.
                void navigate(
                  {
                    pathname:
                      currentId === undefined
                        ? target.pathname
                        : `${target.pathname}/${encodeURIComponent(currentId)}`,
                    search: target.search,
                  },
                  { replace: true },
                );
              }}
            >
              {(tools.ownOnly ? OWN_MENU : MENU_VIEWS).map((entry) => {
                const scope = OWN_SCOPES.find((item) => item === entry);
                return (
                  <DropdownMenuRadioItem
                    key={entry}
                    value={scope ? `${SCOPE_PREFIX}${scope}` : entry}
                    closeOnClick
                  >
                    {scope
                      ? t(`myTickets.scopes.${scope}`)
                      : t(`tickets.views.${entry as TicketView}`)}
                  </DropdownMenuRadioItem>
                );
              })}
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  {t('navigation.ticketViews.sla')}
                </DropdownMenuLabel>
                {MENU_SLA_VIEWS.map((view) => (
                  <DropdownMenuRadioItem key={view} value={view} closeOnClick>
                    {t(`tickets.views.${view}`)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  {t('navigation.ticketViews.status')}
                </DropdownMenuLabel>
                {TICKET_STATUSES.map(({ key, slug, state }) => (
                  <DropdownMenuRadioItem
                    key={key}
                    value={`${STATUS_PREFIX}${slug}`}
                    closeOnClick
                  >
                    <SubstatusIcon status={state} substatusKey={key} />
                    {t(`tickets.substatus.${key}`)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <span className='ml-auto flex shrink-0 items-center gap-0.5'>
          <FilterMenu
            compact
            dimensions={dimensions}
            keyword={keyword}
            onClear={onClearFilters}
          />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant='ghost'
                  size='icon-sm'
                  className={cn(
                    'hover:bg-tint aria-expanded:bg-tint',
                    tools.sort !== tools.defaultSort && 'text-primary',
                  )}
                  aria-label={t('tickets.queue.sort')}
                  title={t('tickets.queue.sort')}
                />
              }
            >
              <ArrowDownUpIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-auto min-w-40'>
              <DropdownMenuRadioGroup
                value={tools.sort}
                onValueChange={(value: string) =>
                  tools.onSort(value as (typeof QUEUE_SORTS)[number])
                }
              >
                {QUEUE_SORTS.map((sort) => (
                  <DropdownMenuRadioItem key={sort} value={sort} closeOnClick>
                    {t(`tickets.queue.sorts.${sort}`)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          {/* Beside filtering and sorting, on a phone's list as beside an open ticket: creating one is not what
              the page is mostly for, so it is an icon here rather than a button by the title; a plus in a square, which weighs as much as the funnel beside it where a bare plus looked further off. */}
          {tools.newTicket ? (
            <Button
              variant='ghost'
              size='icon-sm'
              className='hover:bg-tint'
              nativeButton={false}
              aria-label={t('tickets.create.action')}
              title={t('tickets.create.action')}
              onPointerEnter={preloadNewTicket}
              onFocus={preloadNewTicket}
              render={<Link to={tools.newTicket} />}
            >
              <SquarePlusIcon />
            </Button>
          ) : null}
        </span>
      </div>
      {anyApplied ? (
        <div className='mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5'>
          <AppliedFilters dimensions={dimensions} keyword={keyword} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * The foot of the queue: the next tickets come as it scrolls into view, the button being there for whoever has no such
 * thing to scroll, and to try again after a read that failed, which never repeats by itself.
 */
export function QueueFoot({
  more,
}: {
  readonly more: QueueMore;
}): ReactElement | null {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const { hasMore, loading, failed, load } = more;
  useEffect(() => {
    const element = ref.current;
    if (
      !element ||
      !hasMore ||
      loading ||
      failed ||
      typeof IntersectionObserver === 'undefined'
    )
      return;
    // Made anew after each read, and it reports at once: a tall column keeps reading until the foot is out of sight.
    const observer = new IntersectionObserver((seen) => {
      if (seen.some((entry) => entry.isIntersecting)) load();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasMore, loading, failed, load]);
  if (!hasMore) return null;
  return (
    <div ref={ref} className='flex flex-col items-center gap-1 px-4 py-3'>
      {failed ? (
        <p className='text-center text-xs text-muted-foreground'>
          {t('tickets.queue.moreFailed')}
        </p>
      ) : null}
      {loading ? (
        <Spinner className='text-muted-foreground' />
      ) : (
        <Button variant='ghost' size='sm' onClick={load}>
          {t('tickets.queue.more')}
        </Button>
      )}
    </div>
  );
}
