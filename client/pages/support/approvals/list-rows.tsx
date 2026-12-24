import { useTranslation } from '@nocobase/i18n/client';
import { TicketIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, type To } from 'react-router';

import { Skeleton } from '#components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { cn } from 'cn';

import { approvalStatusKey } from '../approval-states.js';
import { ApprovalStatusMark } from '../badges.js';
import { CompanyLogo } from '../companies/company-logo.js';
import { InitialAvatar } from '../initial-avatar.js';
import { ROW_STACK, rowSkeletonClass, RULED_ROW } from '../list-row-styles.js';
import { CHIP } from '../tasks/list-rows.js';
import { allTicketsLink } from '../tickets/all-tickets-link.js';
import type { Named } from '../types.js';
import { useApprovalFormat } from './format.js';
import type { ApprovalSummary } from './types.js';

// An approval on the approvals list, drawn as a task is on the tasks list: one ruled line whose item's link is stretched
// over it: how it stands as a mark before its number, its item and its company, on the left; when, its ticket, its owner and its
// approver on the right.

/** A person on a row, as their avatar, named on hover with what they are to the approval. */
function Person({
  person,
  role,
}: {
  readonly person: Named;
  readonly role: string;
}): ReactElement {
  return (
    <Tooltip>
      {/* Above the link that fills the row, so a hover reaches it. */}
      <TooltipTrigger render={<span className='relative z-10 flex shrink-0' />}>
        <span className='sr-only'>
          {role} {person.name}
        </span>
        <InitialAvatar id={person.id} name={person.name} size='sm' />
      </TooltipTrigger>
      <TooltipContent>
        {role} {person.name}
      </TooltipContent>
    </Tooltip>
  );
}

/** One approval's line. */
export function ApprovalRow({
  approval,
  to,
}: {
  readonly approval: ApprovalSummary;
  readonly to: To;
}): ReactElement {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  // When it was asked for; a draft, not yet asked, when it was last written.
  const at = approval.submittedAt ?? approval.updatedAt;
  const timeLabel = approval.submittedAt
    ? t('approvals.fields.submittedAt')
    : t('approvals.fields.updatedAt');
  const { ticket } = approval;
  return (
    <li
      className={cn(
        RULED_ROW,
        // On a phone the two lines sit close, as one approval's.
        'max-md:gap-1.5 md:min-h-12 md:py-2',
        // The link's focus shows on the whole row it opens.
        'has-[[data-slot=approval-row-link]:focus-visible]:ring-[3px] has-[[data-slot=approval-row-link]:focus-visible]:ring-ring/50',
      )}
    >
      <div className='flex min-w-0 items-center gap-3 md:flex-1'>
        {/* How it stands, as a task's circle: its mark before the number, named on hover. */}
        <Tooltip>
          <TooltipTrigger
            render={<span className='relative z-10 flex shrink-0' />}
          >
            <ApprovalStatusMark status={approvalStatusKey(approval)} />
          </TooltipTrigger>
          <TooltipContent>
            {t(`approvals.status.${approvalStatusKey(approval)}`)}
          </TooltipContent>
        </Tooltip>
        <span className='shrink-0 text-muted-foreground tabular-nums'>
          {format.number(approval.number)}
        </span>
        <Link
          to={to}
          data-slot='approval-row-link'
          className='min-w-0 truncate leading-snug font-medium outline-none after:absolute after:inset-0'
        >
          {format.itemName(approval.item)}
        </Link>
        {/* Whose request it is: the ticket's company after the item, as a ticket's queue names it. */}
        {ticket?.company ? (
          <span className='flex min-w-0 shrink items-center gap-1.5 text-sm text-muted-foreground'>
            <CompanyLogo
              company={ticket.company}
              size='sm'
              className='size-4 [&_svg]:size-3'
            />
            <span className='truncate'>
              {ticket.company.shortName || ticket.company.name}
            </span>
          </span>
        ) : null}
      </div>
      {/* On a phone one line under the item, from where the number starts: when, its ticket, whose; the ticket gives way. */}
      <div className='flex min-w-0 items-center gap-2 text-xs text-muted-foreground max-md:pl-7 md:shrink-0 md:justify-end'>
        {/* Which time it is, said on hover: when it was submitted, or a draft's last save. Above the link that fills the
            row, so the hover reaches it. */}
        <Tooltip>
          <TooltipTrigger
            render={
              <time
                dateTime={at}
                className='relative z-10 shrink-0 whitespace-nowrap'
              />
            }
          >
            <span className='sr-only'>{timeLabel}</span>
            {format.dateTime(at)}
          </TooltipTrigger>
          <TooltipContent>
            {timeLabel} {format.fullDateTime(at)}
          </TooltipContent>
        </Tooltip>
        {ticket ? (
          // Its ticket, which opens it: above the link that fills the row.
          <Link
            to={allTicketsLink(ticket)}
            title={`${format.ticketNumber(ticket.number)} ${ticket.title}`}
            className={cn(
              CHIP,
              'relative z-10 max-w-64 text-foreground outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring',
            )}
          >
            <TicketIcon
              aria-hidden='true'
              className='size-3.5 shrink-0 text-muted-foreground'
            />
            <span className='shrink-0 text-muted-foreground tabular-nums'>
              {format.ticketNumber(ticket.number)}
            </span>
            <span className='truncate'>{ticket.title}</span>
          </Link>
        ) : null}
        {/* Its owner, as a task's row shows its owner (the ticket's), then who decides; each named on hover. */}
        <span className='ml-1 flex shrink-0 items-center gap-1'>
          {ticket?.owner ? (
            <Person person={ticket.owner} role={t('approvals.fields.owner')} />
          ) : null}
          {/* Who decides, or decided: several while it waits, as any of them may. */}
          {approval.approvers.slice(0, 3).map((person) => (
            <Person
              key={person.id}
              person={person}
              role={t('approvals.fields.approver')}
            />
          ))}
        </span>
      </div>
    </li>
  );
}

/** The list's first load: lines shaped like the real ones (guideline S1). */
export function ApprovalRowsSkeleton({
  rows = 5,
}: {
  readonly rows?: number;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div role='status' aria-label={t('status.loading')} className={ROW_STACK}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={rowSkeletonClass()}>
          <div className='flex items-center gap-3 md:flex-1'>
            <Skeleton className='h-4 w-10' />
            <Skeleton className='h-4 w-48' />
          </div>
          <Skeleton className='h-6 w-64 rounded-md' />
        </div>
      ))}
    </div>
  );
}
