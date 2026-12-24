import { copyText, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import { CopyIcon, EllipsisVerticalIcon, PlusIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect } from 'react';
import { Link, useHref, useLocation, useResolvedPath } from 'react-router';

import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '#components/ui/hover-card';
import { Skeleton } from '#components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

import { useApprovalsChanged } from '../live.js';
import { LoadMoreRows } from '../load-more-rows.js';
import { useBatchedList } from '../use-batched-list.js';
import { ApprovalStatusMark } from '../badges.js';
import { descriptionWords } from '../description-words.js';
import { InitialAvatar } from '../initial-avatar.js';
import { RowError } from '../inline-fields.js';
import { RelativeTime } from '../relative-time.js';
import { SIDE_CARD_ACTION, SideCard } from '../tasks/side-card.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { type ApprovalFormat, useApprovalFormat } from './format.js';
import { useApprovalPermissions } from './permissions.js';
import type { TicketApprovalRow } from './types.js';
import {
  type ApprovalStatusKey,
  approvalStatusKey,
} from '../approval-states.js';
import { Hint } from '#components/hint';
import { CutHint } from '../truncated.js';

export const TICKET_APPROVALS_TITLE_ID = 'ticket-approvals-title';

/** A result's word in its status's colour, as the mark shows it. */
const RESULT_TONE: Partial<Record<ApprovalStatusKey, string>> = {
  approved: 'text-(--status-success)',
  rejected: 'text-destructive',
  returned: 'text-(--status-warning)',
  withdrawnToRevise: 'text-(--status-warning)',
  withdrawn: 'text-muted-foreground',
  terminated: 'text-muted-foreground',
};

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
  const decided = approval.status !== 'draft' && approval.status !== 'running';
  // Who it stands with: its applicant while a draft and once withdrawn, else who decides or decided it.
  const own =
    approval.status === 'draft' ||
    approval.status === 'withdrawn' ||
    approval.withdrawnToRevise;
  const people = own
    ? approval.applicant
      ? [approval.applicant]
      : []
    : approval.approvers;
  const person = people[0];
  const names = format.names(people.map(({ name }) => name));
  const line = own
    ? 'approvals.card.applicantLine'
    : 'approvals.card.approverLine';
  // Its latest step: when it was decided or withdrawn, when it was asked for, or a draft's last save.
  const at = decided
    ? approval.statusChangedAt
    : (approval.submittedAt ?? approval.updatedAt);
  return (
    <div className='flex flex-col gap-3'>
      <div className='flex items-start gap-2'>
        <ApprovalStatusMark
          status={approvalStatusKey(approval)}
          decorative
          className='mt-0.5'
        />
        <CutHint
          text={format.itemName(approval.item)}
          render={
            <p className='line-clamp-2 min-w-0 leading-snug font-medium break-words' />
          }
        >
          <span className='sr-only'>
            {t(`approvals.status.${approvalStatusKey(approval)}`)}{' '}
          </span>
          <span className='mr-1.5 font-normal text-muted-foreground tabular-nums'>
            {format.number(approval.number)}
          </span>
          {format.itemName(approval.item)}
        </CutHint>
      </div>
      {words ? (
        <CutHint
          text={words}
          render={
            <p className='line-clamp-4 pl-6 leading-relaxed break-words whitespace-pre-line text-muted-foreground' />
          }
        >
          {words}
        </CutHint>
      ) : null}
      {/* Its foot says where it stands: whom it waits on, or who decided or withdrew it in the status's colour, with
          the approver's comment under their name as a reply; the mark above has already said which. */}
      <div className='-mx-4 -mb-2 flex flex-col gap-1 border-t px-4 pt-2'>
        <div className='flex items-center gap-3 text-xs text-muted-foreground'>
          {person ? (
            <span className='flex min-w-0 items-center gap-1.5'>
              {people.slice(0, 3).map(({ id, name }) => (
                <InitialAvatar
                  key={id}
                  id={id}
                  name={name}
                  size='sm'
                  className='data-[size=sm]:size-5'
                />
              ))}
              {decided ? (
                <>
                  {/* Named for the part they took: its approver, or its applicant who withdrew it. */}
                  <CutHint text={names} render={<span className='truncate' />}>
                    {t(line, { name: names })}
                  </CutHint>
                  <span
                    className={cn(
                      'shrink-0 font-medium',
                      RESULT_TONE[approvalStatusKey(approval)],
                    )}
                  >
                    {t(`approvals.status.${approvalStatusKey(approval)}`)}
                  </span>
                </>
              ) : (
                <CutHint
                  text={t(
                    approval.status === 'running'
                      ? 'approvals.detail.waiting'
                      : line,
                    { name: names },
                  )}
                  render={<span className='truncate' />}
                >
                  {t(
                    approval.status === 'running'
                      ? 'approvals.detail.waiting'
                      : line,
                    { name: names },
                  )}
                </CutHint>
              )}
            </span>
          ) : null}
          <RelativeTime
            at={at}
            full={new Date(at).toLocaleString(locale)}
            className='relative z-10 ml-auto shrink-0'
          />
        </div>
        {decided && approval.decisionComment ? (
          // Under the name, past its avatar, as a comment's text sits under its writer.
          <CutHint
            text={approval.decisionComment}
            render={
              <p className='line-clamp-3 pl-6.5 text-sm leading-relaxed break-words whitespace-pre-wrap' />
            }
          >
            {approval.decisionComment}
          </CutHint>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The ticket page's Approvals card: the approvals on this ticket with their status and approver,
 * newest first, and New approval for who may create one and handle the ticket. A number opens the approval over the
 * ticket, unless this ticket page is itself opened over an approval, or the viewer could not open it (text then).
 * The server answers what others submitted to everyone who may see the ticket, and drafts to their applicant.
 */
export function TicketApprovalsCard({
  ticketId,
  canHandle,
  nested,
  revision,
  focusApprovalId,
  onFocused,
  onSettled,
}: {
  readonly ticketId: string;
  readonly canHandle: boolean;
  readonly nested: boolean;
  /** Moves when the ticket was read again, so the card follows it (polling, Refresh, a write). */
  readonly revision: number;
  /** An approval a dialog just created: focused once it shows. */
  readonly focusApprovalId: string | null;
  readonly onFocused: () => void;
  /** Its first read answered, or it has nothing to read, so the side column can show it at its size. */
  readonly onSettled?: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const toaster = useToaster();
  const { session } = useAuthentication();
  const approvalsHref = useHref('/approvals');
  const format = useApprovalFormat();
  const { canCreate } = useApprovalPermissions();

  // Its own page's address, in the view the viewer has it in: Created by me or Assigned to me before All.
  function copyLink(approval: TicketApprovalRow): void {
    const me = session?.user.id;
    const view =
      approval.applicant?.id === me
        ? 'mine'
        : approval.approvers.some((person) => person.id === me)
          ? 'approver'
          : 'all';
    void copyText(
      new URL(
        `${approvalsHref}/${view}/${encodeURIComponent(approval.id)}`,
        window.location.origin,
      ).href,
    ).then((copied) =>
      toaster.show(
        copied
          ? { type: 'success', title: t('approvals.toast.linkCopied') }
          : { type: 'error', title: t('support.copyFailed') },
      ),
    );
  }
  const request = useBatchedList<TicketApprovalRow>(
    `tickets/${encodeURIComponent(ticketId)}/approvals`,
  );
  const { reload } = request;
  useEffect(() => {
    if (revision > 0) reload();
  }, [revision, reload]);
  // Decided, returned or withdrawn anywhere: the plugin writes the approval, not the ticket.
  useApprovalsChanged(reload);
  const approvals = request.rows;
  const settled = approvals !== undefined || request.error !== undefined;
  useEffect(() => {
    if (settled) onSettled?.();
  }, [settled, onSettled]);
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

  const actions =
    canHandle && canCreate ? (
      <Button
        variant='ghost'
        size='xs'
        className={SIDE_CARD_ACTION}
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
                      <ApprovalStatusMark
                        status={approvalStatusKey(approval)}
                      />
                    </TooltipTrigger>
                    <TooltipContent align='start'>
                      {t(`approvals.status.${approvalStatusKey(approval)}`)}
                    </TooltipContent>
                  </Tooltip>
                  <span className='shrink-0 text-muted-foreground tabular-nums'>
                    {format.number(approval.number)}
                  </span>
                  <div className='min-w-0 flex-1'>
                    {openable ? (
                      <CutHint
                        text={format.itemName(approval.item)}
                        render={
                          <RecordLink
                            data-ticket-approval={approval.id}
                            to={{
                              pathname: `approvals/${encodeURIComponent(approval.id)}`,
                              search: location.search,
                            }}
                            // The whole row opens it, and answers the pointer with its background rather than an underline.
                            className='block truncate after:absolute after:inset-0 hover:no-underline'
                          />
                        }
                      >
                        {format.itemName(approval.item)}
                      </CutHint>
                    ) : (
                      <CutHint
                        text={format.itemName(approval.item)}
                        render={
                          <span
                            data-ticket-approval={approval.id}
                            tabIndex={-1}
                            className='block truncate outline-none'
                          />
                        }
                      >
                        {format.itemName(approval.item)}
                      </CutHint>
                    )}
                  </div>
                  {approval.approvers.slice(0, 3).map((person) => (
                    <Hint
                      key={person.id}
                      text={t('approvals.card.approverLine', {
                        name: person.name,
                      })}
                      render={<span className='relative z-10 flex shrink-0' />}
                    >
                      <span className='sr-only'>
                        {t('approvals.card.approverLine', {
                          name: person.name,
                        })}
                      </span>
                      <InitialAvatar
                        id={person.id}
                        name={person.name}
                        size='sm'
                        className='data-[size=sm]:size-5'
                      />
                    </Hint>
                  ))}
                  {/* As a task's row: its actions behind the dots, here its link, to who may open it. */}
                  {approval.canOpen ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant='ghost'
                            size='icon-xs'
                            // The dots, not the button around them, end where the actions above do.
                            className='relative z-10 -mr-1.5 text-muted-foreground'
                            aria-label={t('support.actions.moreActions')}
                          />
                        }
                      >
                        <EllipsisVerticalIcon />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align='end'
                        className='w-auto min-w-32'
                      >
                        <DropdownMenuGroup>
                          <DropdownMenuItem onClick={() => copyLink(approval)}>
                            <CopyIcon />
                            {t('approvals.card.copyLink')}
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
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
