import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import { PlusIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect } from 'react';
import { Link, useLocation, useResolvedPath } from 'react-router';

import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';

import { LoadMoreRows } from '../load-more-rows.js';
import { useBatchedList } from '../use-batched-list.js';
import { ApprovalStatusBadge } from '../badges.js';
import { InitialAvatar } from '../initial-avatar.js';
import { RowError } from '../inline-fields.js';
import { SideCard } from '../tasks/side-card.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { useApprovalFormat } from './format.js';
import { useApprovalPermissions } from './permissions.js';
import type { TicketApprovalRow } from './types.js';

export const TICKET_APPROVALS_TITLE_ID = 'ticket-approvals-title';

/**
 * The ticket page's Approvals card (design §3.8): the approvals on this ticket with their status, amount and approver,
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
            const label = `${format.number(approval.number)} · ${format.itemName(approval.item)}`;
            const openable = approval.canOpen && !nested;
            return (
              <li
                key={approval.id}
                className={cn(
                  'relative -mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm',
                  openable && 'transition-colors hover:bg-hover',
                )}
              >
                {openable ? (
                  <RecordLink
                    data-ticket-approval={approval.id}
                    to={{
                      pathname: `approvals/${encodeURIComponent(approval.id)}`,
                      search: location.search,
                    }}
                    title={label}
                    // The whole row opens it, and answers the pointer with its background rather than an underline.
                    className='min-w-0 truncate after:absolute after:inset-0 hover:no-underline'
                  >
                    {label}
                  </RecordLink>
                ) : (
                  <span
                    data-ticket-approval={approval.id}
                    tabIndex={-1}
                    title={label}
                    className='min-w-0 truncate outline-none'
                  >
                    {label}
                  </span>
                )}
                {approval.amount !== null ? (
                  <span className='shrink-0 text-xs text-muted-foreground tabular-nums'>
                    {format.amount(approval.amount)}
                  </span>
                ) : null}
                <span className='ml-auto flex shrink-0 items-center gap-2'>
                  <ApprovalStatusBadge status={approval.status} size='sm' />
                  {approval.approver ? (
                    <span
                      className='relative z-10 flex'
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
                        className='data-[size=sm]:size-5 [&_[data-slot=avatar-fallback]]:text-[0.625rem]'
                      />
                    </span>
                  ) : null}
                </span>
              </li>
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
