import { copyText, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { MoreHorizontalIcon, PencilIcon, LinkIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';

import { BackButton } from '#components/back-button';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { Button } from '#components/ui/button';
import { cn } from 'cn';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';

import { useCollapsedSidebarOnPage } from '../../../../layouts/use-collapsed-sidebar-on-page.js';
import {
  TICKET_APPROVALS_TITLE_ID,
  TicketApprovalsCard,
} from '../../approvals/ticket-card.js';
import { statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useTicketFormat } from '../format.js';
import {
  TICKET_LIFECYCLE,
  useTicketLifecycle,
  useTicketOptions,
} from '../options.js';
import { RefreshButton } from '../refresh-button.js';
import type {
  Entry,
  TicketDetail,
  TicketPageOutletContext,
  TicketsOutletContext,
} from '../types.js';
import {
  TICKET_TASKS_TITLE_ID,
  TicketTasksCard,
} from '../../tasks/ticket-card.js';
import { CustomerCard, PropertiesCard, SlaCard } from './cards.js';
import { ClaimButton } from './claim-button.js';
import { Composer } from './composer.js';
import { TicketSlaBadge } from './sla-badge.js';
import { TicketQueue } from './queue.js';
import { Timeline } from './timeline.js';
import { useTimeline } from './timeline-data.js';

// The page's columns. From lg up the page itself holds still: it is exactly as tall as the content area, the screen less
// the header's h-16 in spacing units as a density preset scales it (the negative margins undo the page's padding), and
// each column scrolls apart. The side column is white from the top of the page to
// its bottom, against its right edge, as a company's page has it.
const FIXED_PAGE =
  'lg:-my-8 lg:h-[calc(100svh-var(--spacing)*16)] lg:grid-rows-[minmax(0,1fr)] lg:items-stretch';
const COLUMNS = `grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] ${FIXED_PAGE}`;
// Opened from a list, the list's tickets come first from xl up, against the page's left edge.
const QUEUE_COLUMNS = `grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[20rem_minmax(0,1fr)_19rem] ${FIXED_PAGE}`;
const QUEUE =
  'hidden xl:-ml-8 xl:block xl:min-h-0 xl:overflow-y-auto xl:border-r xl:[scrollbar-width:thin]';
// The conversation's column, half the page's padding above its title: the conversation scrolls, and the composer stays
// at the column's foot over it, through frosted glass, even under a short conversation.
const MIDDLE =
  '-mt-3 flex min-w-0 flex-col gap-4 md:-mt-4 lg:mt-0 lg:min-h-0 lg:gap-0';
const COMPOSER_FOOT = cn(
  'lg:sticky lg:bottom-0 lg:z-10 lg:mt-auto lg:pt-3 lg:pb-2',
  // The glass, on a layer reaching above the foot that fades in: the conversation melts into it, with no edge.
  'lg:before:pointer-events-none lg:before:absolute lg:before:inset-x-0 lg:before:-top-8 lg:before:bottom-0 lg:before:-z-10',
  'lg:before:bg-linear-to-t lg:before:from-background/90 lg:before:via-background/70 lg:before:to-transparent lg:before:backdrop-blur-sm',
  'lg:before:[mask-image:linear-gradient(to_top,black_55%,transparent)]',
);
// `scroll-pt`: an entry scrolled to is not left under the title that stays above the conversation.
const CONVERSATION =
  'flex min-w-0 flex-col gap-4 lg:min-h-0 lg:flex-1 lg:scroll-pt-20 lg:overflow-y-auto lg:[scrollbar-width:thin]';
// The title stays at the column's head while the conversation scrolls under it, through the same glass as the composer
// at its foot. The conversation's top padding is here, not on the column: a sticky element stops short of its scroller's.
const CONVERSATION_HEAD = cn(
  'lg:sticky lg:top-0 lg:z-10 lg:pt-4 lg:pb-2',
  'lg:before:pointer-events-none lg:before:absolute lg:before:inset-x-0 lg:before:top-0 lg:before:-bottom-4 lg:before:-z-10',
  'lg:before:bg-linear-to-b lg:before:from-background/90 lg:before:via-background/70 lg:before:to-transparent lg:before:backdrop-blur-sm',
  'lg:before:[mask-image:linear-gradient(to_bottom,black_70%,transparent)]',
);
// The conversation scrolls, and its foot's glass reaches, the whole middle of the page: over the gaps to the columns
// beside it, or the page's padding where there is none, with its contents kept in the column.
const MIDDLE_EDGES = 'lg:-mr-6 lg:-ml-8 lg:pr-6 lg:pl-8';
const MIDDLE_EDGES_BESIDE_QUEUE = cn(MIDDLE_EDGES, 'xl:-ml-6 xl:pl-6');
const ASIDE =
  'flex min-w-0 flex-col gap-6 lg:-mr-8 lg:min-h-0 lg:overflow-y-auto lg:border-l lg:bg-card lg:p-6 lg:[scrollbar-width:thin]';

/** How often the open ticket is read again, so the SLA's remaining times keep up (design §3.4). */
const DETAIL_REFRESH_MS = 60_000;

/**
 * Route `:ticketId` under every view that lists tickets (a tickets tab, My tickets, a company's Tickets tab, a
 * contact's drawer): the ticket's own page, covering that view (design §3.4). It leaves by the back button, which
 * follows the parent it was opened from.
 */
export default function TicketPage({
  customerDrawers = false,
}: {
  /** The route has the company and contact drawers under it (`customer-drawers.tsx`), so the names open them. */
  readonly customerDrawers?: boolean;
}): ReactElement {
  const { ticketId = '' } = useParams();
  // A ticket's conversation and its details need the width.
  useCollapsedSidebarOnPage();
  return (
    <TicketPageContent
      key={ticketId}
      ticketId={ticketId}
      customerDrawers={customerDrawers}
    />
  );
}

function TicketPageContent({
  ticketId,
  customerDrawers,
}: {
  readonly ticketId: string;
  readonly customerDrawers: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const location = useLocation();
  const navigate = useNavigate();
  const format = useTicketFormat();
  const parent = useOutletContext<Partial<TicketsOutletContext> | undefined>();
  const reloadList = parent?.reload;
  // Opened over a task page: its Tasks card's titles read as plain text (one level of nesting, tasks design §3.1).
  const nested = parent?.nested === true;
  const queue = parent?.queue;
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const clearFocusTask = useCallback(() => setFocusTaskId(null), []);
  const [focusApprovalId, setFocusApprovalId] = useState<string | null>(null);
  const clearFocusApproval = useCallback(() => setFocusApprovalId(null), []);

  const request = useListData<{ data: TicketDetail }>(
    `tickets/${encodeURIComponent(ticketId)}`,
  );
  const { reload: reloadTicket, replaceData } = request;
  const [gone, setGone] = useState(false);
  const notFound = gone || statusOf(request.error) === 404;
  const ticket = notFound ? undefined : request.data?.data;
  const timeline = useTimeline(ticketId);
  const { reloadNewest, append } = timeline;
  const ticketOptions = useTicketOptions();
  const lifecycle = useTicketLifecycle(TICKET_LIFECYCLE, ticketId);

  useEffect(() => {
    if (statusOf(request.error) === 404) reloadList?.();
  }, [request.error, reloadList]);

  const refreshAll = useCallback(() => {
    reloadTicket();
    reloadNewest();
    reloadList?.();
  }, [reloadTicket, reloadNewest, reloadList]);
  // A task linked, unlinked, created or changed over this page: its timeline records it (tasks design §3.7).
  const tasksChanged = useCallback(() => {
    reloadTicket();
    reloadNewest();
    reloadList?.();
  }, [reloadTicket, reloadNewest, reloadList]);
  // An approval opened over this ticket was deleted: its card's title takes the focus (approvals design §3.7).
  const focusApprovalsTitle = useCallback(() => {
    const focus = (): void =>
      document.getElementById(TICKET_APPROVALS_TITLE_ID)?.focus();
    requestAnimationFrame(focus);
    window.setTimeout(() => {
      if (document.activeElement === document.body) focus();
    }, 400);
  }, []);
  const focusTasksTitle = useCallback(() => {
    const focus = (): void =>
      document.getElementById(TICKET_TASKS_TITLE_ID)?.focus();
    requestAnimationFrame(focus);
    window.setTimeout(() => {
      if (document.activeElement === document.body) focus();
    }, 400);
  }, []);

  const onSaved = useCallback(
    (saved: TicketDetail) => {
      replaceData({ data: saved });
      // Each change writes its activity entry (C-16).
      reloadNewest();
      reloadList?.();
    },
    [replaceData, reloadNewest, reloadList],
  );
  const onNotFound = useCallback(() => {
    setGone(true);
    reloadList?.();
  }, [reloadList]);

  // Someone else moved the ticket on: the polled lifecycle view is ahead of the page (design §3.4).
  const polledVersion = lifecycle.view?.version ?? null;
  const shownVersion = ticket?.version;
  useEffect(() => {
    if (
      polledVersion !== null &&
      shownVersion !== undefined &&
      polledVersion > shownVersion
    )
      refreshAll();
  }, [polledVersion, shownVersion, refreshAll]);
  useEffect(() => {
    const timer = window.setInterval(reloadTicket, DETAIL_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reloadTicket]);

  const [titleElement, setTitleElement] = useState<HTMLSpanElement | null>(
    null,
  );
  // Called as an overlay over the page closes: the dialog hands focus back to its trigger once its exit has run, and
  // that trigger (a menu item) is gone by then, so the title is focused again if focus fell to the page.
  const focusTitle = useCallback(() => {
    requestAnimationFrame(() => titleElement?.focus());
    window.setTimeout(() => {
      if (document.activeElement === document.body) titleElement?.focus();
    }, 400);
  }, [titleElement]);
  // Opened right after it was created: the title takes the focus (design I-3).
  const focusOnLoad =
    (location.state as { focusTitle?: boolean } | null)?.focusTitle === true;
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!focusOnLoad || focusedRef.current || !ticket || !titleElement) return;
    focusedRef.current = true;
    titleElement.focus();
  }, [focusOnLoad, ticket, titleElement]);

  const notFoundRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (gone) notFoundRef.current?.focus();
  }, [gone]);

  const conversationEndRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const onPosted = useCallback(
    (entries: readonly Entry[], saved: TicketDetail) => {
      replaceData({ data: saved });
      append(entries);
      reloadNewest();
      reloadList?.();
      requestAnimationFrame(() => {
        conversationEndRef.current?.scrollIntoView?.({ block: 'nearest' });
        endRef.current?.scrollIntoView?.({ block: 'nearest' });
      });
    },
    [replaceData, append, reloadNewest, reloadList],
  );

  const outletContext = useMemo<TicketPageOutletContext | undefined>(
    () =>
      ticket
        ? {
            ticket,
            onSaved,
            onNotFound,
            focusTitle,
            reload: tasksChanged,
            // The company or contact drawer's record was deleted: back on the ticket's title.
            afterDelete: focusTitle,
            focusAfterDelete: focusTasksTitle,
            nested: true,
            fromTicket: {
              id: ticket.id,
              number: ticket.number,
              title: ticket.title,
            },
            focusTask: setFocusTaskId,
            focusApproval: setFocusApprovalId,
            focusAfterApprovalDelete: focusApprovalsTitle,
          }
        : undefined,
    [
      ticket,
      onSaved,
      onNotFound,
      focusTitle,
      tasksChanged,
      focusTasksTitle,
      focusApprovalsTitle,
    ],
  );

  const pausedDefault = ticketOptions.options?.substatuses.paused.find(
    (item) => item.isDefault,
  );

  const header = (
    <PageHeader
      // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button"). Not while the
      // list's tickets stand beside it (from xl up, see QUEUE): the list is already in view.
      back={
        <span className={queue ? 'xl:hidden' : undefined}>
          <BackButton />
        </span>
      }
      compact
      // The ticket's number before its title, outside the heading so that reads as the title alone.
      media={
        ticket ? (
          <span className='block py-1 font-heading text-xl leading-8 font-normal tracking-[-0.035em] whitespace-nowrap text-muted-foreground tabular-nums'>
            {format.number(ticket.number)}
          </span>
        ) : undefined
      }
      title={
        <span
          ref={setTitleElement}
          tabIndex={-1}
          className='break-words outline-none'
        >
          {ticket ? (
            ticket.title
          ) : notFound || request.error ? (
            t('tickets.detail.title')
          ) : (
            // While the ticket loads its title is a skeleton, not a placeholder word (S1).
            <Skeleton className='inline-block h-8 w-64 align-middle' />
          )}
        </span>
      }
      // Only the SLA by the title: the ticket's status and priority are at the top of its side column.
      titleBadge={
        ticket && ticket.sla.status !== 'none' ? (
          // 1px down: centred boxes read high, as Chinese glyphs sit low in the title's line.
          <span className='inline-flex translate-y-px'>
            <TicketSlaBadge sla={ticket.sla} />
          </span>
        ) : undefined
      }
      // Beside the title, as on a company's page: refreshing the ticket, and its own menu.
      titleActions={
        ticket ? (
          <>
            <RefreshButton
              loading={request.loading}
              onRefresh={refreshAll}
              variant='ghost'
            />
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant='ghost'
                    size='icon-sm'
                    aria-label={t('support.actions.moreActions')}
                  />
                }
              >
                <MoreHorizontalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end' className='w-auto min-w-40'>
                <DropdownMenuGroup>
                  {ticket.can.handle ? (
                    <DropdownMenuItem
                      onClick={() =>
                        void navigate({
                          pathname: 'edit',
                          search: location.search,
                        })
                      }
                    >
                      <PencilIcon />
                      {t('support.actions.edit')}
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem
                    onClick={() => {
                      void copyText(window.location.href).then((copied) =>
                        toaster.show(
                          copied
                            ? {
                                type: 'success',
                                title: t('tickets.detail.linkCopied'),
                              }
                            : {
                                type: 'error',
                                title: t('support.copyFailed'),
                              },
                        ),
                      );
                    }}
                  >
                    <LinkIcon />
                    {t('tickets.detail.copyLink')}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : undefined
      }
    />
  );

  const edges = queue ? MIDDLE_EDGES_BESIDE_QUEUE : MIDDLE_EDGES;
  let body: ReactElement;
  if (notFound || (request.error && !ticket)) {
    body = (
      <LoadError
        ref={notFoundRef}
        error={notFound ? undefined : request.error}
        notFound={notFound}
        notFoundMessage={t('tickets.error.notFound')}
        onRetry={reloadTicket}
        notFoundAction={
          <Button
            variant='outline'
            size='sm'
            nativeButton={false}
            render={
              <Link
                replace
                to={{ pathname: '..', search: location.search }}
                relative='route'
              />
            }
          >
            {t('navigation.back')}
          </Button>
        }
      />
    );
  } else if (!ticket) {
    body = (
      // The list stays beside it while another of its tickets loads.
      <div className={queue ? QUEUE_COLUMNS : COLUMNS}>
        {queue ? (
          <div className={QUEUE}>
            <TicketQueue tickets={queue} currentId={ticketId} />
          </div>
        ) : null}
        <div className={MIDDLE}>
          <div className={cn(CONVERSATION, edges)}>
            <div className={cn(CONVERSATION_HEAD, edges)}>{header}</div>
            <div
              role='status'
              aria-label={t('status.loading')}
              className='flex flex-col gap-3'
            >
              <Skeleton className='h-24 w-full' />
              <Skeleton className='h-5 w-2/3' />
              <Skeleton className='h-24 w-full' />
            </div>
          </div>
        </div>
        <div className={ASIDE}>
          <DetailSkeleton />
        </div>
      </div>
    );
  } else {
    body = (
      // As a company's page: the header heads the left column, so the side column starts at the top of the page.
      <div className={queue ? QUEUE_COLUMNS : COLUMNS}>
        {queue ? (
          <div className={QUEUE}>
            <TicketQueue tickets={queue} currentId={ticket.id} />
          </div>
        ) : null}
        <div className={MIDDLE}>
          <div className={cn(CONVERSATION, edges)}>
            <div className={cn(CONVERSATION_HEAD, edges)}>{header}</div>
            <Timeline ticket={ticket} timeline={timeline} />
            <div className={cn(COMPOSER_FOOT, edges)}>
              {ticket.can.handle ? (
                <Composer
                  ticket={ticket}
                  pausedDefault={pausedDefault}
                  onPosted={onPosted}
                  onStale={refreshAll}
                  onForbidden={reloadTicket}
                  onNotFound={onNotFound}
                />
              ) : (
                <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed bg-card p-4 text-sm text-muted-foreground'>
                  <p>
                    {ticket.can.claim
                      ? t('tickets.claim.readOnly')
                      : t('tickets.detail.readOnly')}
                  </p>
                  {ticket.can.claim ? (
                    <ClaimButton
                      ticket={ticket}
                      onClaimed={onSaved}
                      onStale={refreshAll}
                    />
                  ) : null}
                </div>
              )}
            </div>
            {/* After the foot, at the very end of the scrolling: scrolling here shows the newest entry above it. */}
            <div ref={conversationEndRef} className='lg:-mt-4' />
          </div>
          {/* On a narrow screen the page scrolls as one: scrolling this into view shows the newest entry and the composer. */}
          <div ref={endRef} />
        </div>
        {/* Below the conversation on a narrow screen, beside it from lg up (design §3.4). */}
        <aside className={ASIDE}>
          <PropertiesCard
            ticket={ticket}
            onSaved={onSaved}
            onNotFound={onNotFound}
            onChanged={refreshAll}
            client={lifecycle.client}
            options={ticketOptions.options}
            optionsError={Boolean(ticketOptions.error)}
            onRetryOptions={ticketOptions.reload}
          />
          <CustomerCard
            ticket={ticket}
            onSaved={onSaved}
            onNotFound={onNotFound}
            drawers={customerDrawers}
          />
          <TicketTasksCard
            ticketId={ticket.id}
            canHandle={ticket.can.handle}
            nested={nested}
            // The ticket's reads (Refresh, polling, a write) move it, and the card reads its tasks again.
            revision={request.revision}
            focusTaskId={focusTaskId}
            onFocused={clearFocusTask}
            onChanged={tasksChanged}
          />
          <TicketApprovalsCard
            ticketId={ticket.id}
            canHandle={ticket.can.handle}
            nested={nested}
            revision={request.revision}
            focusApprovalId={focusApprovalId}
            onFocused={clearFocusApproval}
          />
          <SlaCard ticket={ticket} />
        </aside>
      </div>
    );
  }

  return (
    <>
      <RouteChildPage>
        <PageContainer>
          {/* When the ticket fails, the header stands alone above the error; loading, it heads the middle column. */}
          {ticket || !(notFound || request.error) ? null : header}
          {body}
        </PageContainer>
      </RouteChildPage>
      {/* The edit dialog, the task dialogs and a linked task's page stack on this page (I9). */}
      {outletContext ? <Outlet context={outletContext} /> : null}
    </>
  );
}
