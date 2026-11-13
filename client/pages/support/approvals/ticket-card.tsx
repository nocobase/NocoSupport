import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import { PlusIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect } from 'react';
import { Link, useLocation, useResolvedPath } from 'react-router';

import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '#components/ui/hover-card';
import { Skeleton } from '#components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { LoadMoreRows } from '../load-more-rows.js';
import { useBatchedList } from '../use-batched-list.js';
import { ApprovalStatusMark } from '../badges.js';
import { descriptionWords } from '../description-words.js';
import { InitialAvatar } from '../initial-avatar.js';
import { RowError } from '../inline-fields.js';
import { RelativeTime } from '../relative-time.js';
import { SideCard } from '../tasks/side-card.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { type ApprovalFormat, useApprovalFormat } from './format.js';
import { useApprovalPermissions } from './permissions.js';
import type { TicketApprovalRow } from './types.js';

export const TICKET_APPROVALS_TITLE_ID = 'ticket-approvals-title';

/** What hovering an approval's row shows, before anyone opens it: as the row reads, with room for more of it. */
function ApprovalPreview({
  approval,
  format,
}: {
  readonly approval: TicketApprovalRow;
  readonly format: ApprovalFormat;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const words = approval.description
    ? descriptionWords(approval.description)
    : '';
  // When it was asked for; a draft, not yet asked, when it was last written.
  const at = approval.submittedAt ?? approval.updatedAt;
  return (
    <div className='flex flex-col gap-3'>
      <div className='flex items-start gap-2'>
        <ApprovalStatusMark
          status={approval.status}
          decorative
          className='mt-0.5'
        />
        <p className='line-clamp-2 min-w-0 leading-snug font-medium break-words'>
          <span className='sr-only'>
            {t(`approvals.status.${approval.status}`)}{' '}
          </span>
          <span className='mr-1.5 font-normal text-muted-foreground tabular-nums'>
            {format.number(approval.number)}
          </span>
          {format.itemName(approval.item)}
        </p>
      </div>
      {words ? (
        <p className='line-clamp-4 pl-6 leading-relaxed break-words whitespace-pre-line text-muted-foreground'>
          {words}
        </p>
      ) : null}
      <div className='-mx-4 -mb-2 flex items-center gap-3 border-t px-4 pt-2 text-xs text-muted-foreground'>
        {approval.approver ? (
          <span className='flex min-w-0 items-center gap-1.5'>
            <InitialAvatar
              id={approval.approver.id}
              name={approval.approver.name}
              size='sm'
              className='data-[size=sm]:size-5'
            />
            <span className='truncate'>
              {t('approvals.card.approverLine', {
                name: approval.approver.name,
              })}
            </span>
          </span>
        ) : null}
        <RelativeTime
          at={at}
          full={new Date(at).toLocaleString(locale)}
          className='relative z-10 ml-auto shrink-0'
        />
      </div>
    </div>
  );
}

/**
 * The ticket page's Approvals card (design §3.8): the approvals on this ticket with their status and approver,
 * newest first, and New approval for who may create one and handle the ticket. A number opens the approval over the
 * ticket, unless this ticket page is itself opened over an approval, or the viewer could not open it (text then).
 * Shown with any approvals action, as the server answers the rows only then.
 */
export function TicketApprovalsCard({
  ticketId,
  canHandle,
  nested,
  revision,
  focusApprovalId,
  onFocused,
}: {
  readonly ticketId: string;
  readonly canHandle: boolean;
  readonly nested: boolean;
  /** Moves when the ticket was read again, so the card follows it (polling, Refresh, a write). */
  readonly revision: number;
  /** An approval a dialog just created: focused once it shows. */
  readonly focusApprovalId: string | null;
  readonly onFocused: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const location = useLocation();
  const format = useApprovalFormat();
  const { any, canCreate, pending } = useApprovalPermissions();
  const request = useBatchedList<TicketApprovalRow>(
    `tickets/${encodeURIComponent(ticketId)}/approvals`,
    { active: any },
  );
  const { reload } = request;
  useEffect(() => {
    if (revision > 0 && any) reload();
  }, [revision, reload, any]);
  const approvals = request.rows;
  // Back from an approval opened over this ticket: focus its row again (A6), else the card's title.
  const ownPath = useResolvedPath('.').pathname.replace(/\/+$/u, '');
  const focusTitle = useCallback(
    () => document.getElementById(TICKET_APPROVALS_TITLE_ID)?.focus(),
    [],
  );
  useFocusOnReturn(
    location.pathname.startsWith(`${ownPath}/approvals/`),
    focusTitle,
    'approvals',
  );
  // Once: the new row takes focus when it first shows; later reloads never pull focus (A6, A7).
  useEffect(() => {
    if (!focusApprovalId || !approvals) return;
    const row = document.querySelector<HTMLElement>(
      `[data-ticket-approval="${CSS.escape(focusApprovalId)}"]`,
    );
    if (!row) return;
    row.focus();
    onFocused();
  }, [focusApprovalId, approvals, onFocused]);

  if (pending || !any) return null;

  const actions =
    canHandle && canCreate ? (
      <Button
        variant='ghost'
        size='xs'
        className='text-muted-foreground'
        nativeButton={false}
        render={
          <Link to={{ pathname: 'new-approval', search: location.search }} />
        }
      >
        <PlusIcon data-icon='inline-start' />
        {t('approvals.new')}
      </Button>
    ) : undefined;

  let content: ReactElement;
  if (request.error && !approvals) {
    content = (
      <div className='flex flex-wrap items-center gap-2'>
        <RowError message={t('approvals.card.failed')} />
        <Button variant='outline' size='sm' onClick={reload}>
          {t('status.retry')}
        </Button>
      </div>
    );
  } else if (!approvals) {
    content = (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-2'
      >
        <Skeleton className='h-4 w-3/4' />
        <Skeleton className='h-4 w-1/2' />
      </div>
    );
  } else if (approvals.length === 0) {
    content = (
      <p className='text-sm text-muted-foreground'>
        {t('approvals.card.empty')}
      </p>
    );
  } else {
    // Less the rows' hover padding at its foot, as a ticket's tasks do: the two lists read as one kind of row.
    content = (
      <div className='-mb-1.5 flex flex-col gap-1'>
        <ul className='flex flex-col gap-0.5'>
          {approvals.map((approval) => {
            const openable = approval.canOpen && !nested;
            return (
              // The row, not its title, is what hovering answers to and what the preview stands beside, as a task's.
              <HoverCard key={approval.id}>
                <HoverCardTrigger
                  delay={120}
                  closeDelay={100}
                  render={
                    <li
                      className={cn(
                        'relative -mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm',
                        openable && 'transition-colors hover:bg-hover',
                      )}
                    />
                  }
                >
                  {/* As a task's row reads: how it stands as a mark, the number, the item, and who decides. */}
                  <Tooltip>
                    <TooltipTrigger
                      render={<span className='relative z-10 flex shrink-0' />}
                    >
                      <ApprovalStatusMark status={approval.status} />
                    </TooltipTrigger>
                    <TooltipContent align='start'>
                      {t(`approvals.status.${approval.status}`)}
                    </TooltipContent>
                  </Tooltip>
                  <span className='shrink-0 text-muted-foreground tabular-nums'>
                    {format.number(approval.number)}
                  </span>
                  <div className='min-w-0 flex-1'>
                    {openable ? (
                      <RecordLink
                        data-ticket-approval={approval.id}
                        to={{
                          pathname: `approvals/${encodeURIComponent(approval.id)}`,
                          search: location.search,
                        }}
                        // The whole row opens it, and answers the pointer with its background rather than an underline.
                        className='block truncate after:absolute after:inset-0 hover:no-underline'
                      >
                        {format.itemName(approval.item)}
                      </RecordLink>
                    ) : (
                      <span
                        data-ticket-approval={approval.id}
                        tabIndex={-1}
                        className='block truncate outline-none'
                      >
                        {format.itemName(approval.item)}
                      </span>
                    )}
                  </div>
                  {approval.approver ? (
                    <span
                      className='relative z-10 flex shrink-0'
                      title={t('approvals.card.approverLine', {
                        name: approval.approver.name,
                      })}
                    >
                      <span className='sr-only'>
                        {t('approvals.card.approverLine', {
                          name: approval.approver.name,
                        })}
                      </span>
                      <InitialAvatar
                        id={approval.approver.id}
                        name={approval.approver.name}
                        size='sm'
                        className='data-[size=sm]:size-5'
                      />
                    </span>
                  ) : null}
                </HoverCardTrigger>
                <HoverCardContent
                  side='left'
                  align='start'
                  sideOffset={8}
                  className='w-96 p-4'
                >
                  <ApprovalPreview approval={approval} format={format} />
                </HoverCardContent>
              </HoverCard>
            );
          })}
        </ul>
        <LoadMoreRows
          remaining={request.remaining}
          loading={request.loading}
          onLoad={request.loadMore}
        />
      </div>
    );
  }

  return (
    <SideCard
      title={t('approvals.card.title')}
      // On the ticket's side column, which frames nothing (as a company's does).
      framed={false}
      titleId={TICKET_APPROVALS_TITLE_ID}
      actions={actions}
    >
      {content}
    </SideCard>
  );
}
